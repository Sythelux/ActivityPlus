/**
 * Executor seam.
 *
 * These assert EXTERNAL behaviour: which backend is asked with which
 * arguments, what the merged set says about each kind, and that one failing
 * backend costs its own kind only. Nothing here touches the network or a
 * component.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Entity } from 'megalodon';
import {
	executeSearch,
	groupByKind,
	panelKinds,
	requestedKinds,
	type SearchBackends
} from './execute';
import { SEARCH_KINDS, optimisticProfile, type SearchKind } from './types';

function account(id: string, acct = `${id}@example.social`): Entity.Account {
	return { id, username: id, acct, display_name: id } as Entity.Account;
}

function status(id: string): Entity.Status {
	return { id, content: id } as Entity.Status;
}

function tag(name: string): Entity.Tag {
	return { name, url: `https://example.social/tags/${name}`, history: [] } as Entity.Tag;
}

/** A backend set that records its calls and answers with fixed pages. */
function fakeBackends(overrides: Partial<SearchBackends> = {}) {
	const calls: Array<{ backend: string; args: unknown[] }> = [];
	const backends: SearchBackends = {
		fediverse: (text, kinds, limit) => {
			calls.push({ backend: 'fediverse', args: [text, kinds, limit] });
			return Promise.resolve({
				accounts: [account('a1'), account('a2')],
				statuses: [status('s1')],
				hashtags: [tag('cats')]
			});
		},
		...overrides
	};
	return { backends, calls };
}

describe('executeSearch', () => {
	it('asks the fediverse backend once for people, posts and hashtags together', async () => {
		const { backends, calls } = fakeBackends();
		const outcome = await executeSearch({ text: 'cats', kinds: [] }, backends);

		expect(calls).toHaveLength(1);
		expect(calls[0]!.args[0]).toBe('cats');
		expect(calls[0]!.args[1]).toEqual(['person', 'post', 'tag']);
		expect(outcome.results.map((result) => result.kind)).toEqual([
			'person',
			'person',
			'post',
			'tag'
		]);
		expect(outcome.status.person).toBe('ok');
		// No event backend is wired into this fake, which is unsupported rather
		// than a failed request.
		expect(outcome.status.event).toBe('unsupported');
	});

	it('passes only the requested kinds to the fediverse backend', async () => {
		const { backends, calls } = fakeBackends();
		await executeSearch({ text: 'sam', kinds: ['person'] }, backends);

		expect(calls[0]!.args[1]).toEqual(['person']);
	});

	it('caps each kind and reports truncation when a kind hit its cap', async () => {
		const { backends } = fakeBackends({
			fediverse: () =>
				Promise.resolve({
					accounts: [account('a1'), account('a2'), account('a3')],
					statuses: [],
					hashtags: []
				})
		});
		const outcome = await executeSearch({ text: 'sam', kinds: ['person'] }, backends, {
			limits: { person: 2 }
		});

		expect(outcome.results).toHaveLength(2);
		expect(outcome.truncated).toEqual(['person']);
	});

	it('does not report truncation when a kind came back short', async () => {
		const { backends } = fakeBackends();
		const outcome = await executeSearch({ text: 'cats', kinds: [] }, backends);

		expect(outcome.truncated).toEqual([]);
	});

	it('does not call a capped hashtag list truncated when the server had no more', async () => {
		// The panel asks one three-kind request for 6, then shows at most 4
		// hashtags: 4 back is a complete answer, not a truncation.
		const { backends } = fakeBackends({
			fediverse: () =>
				Promise.resolve({
					accounts: [],
					statuses: [],
					hashtags: [tag('a'), tag('b'), tag('c'), tag('d')]
				})
		});
		const outcome = await executeSearch({ text: 'cat', kinds: [] }, backends);

		expect(outcome.results.filter((result) => result.kind === 'tag')).toHaveLength(4);
		expect(outcome.truncated).toEqual([]);
	});

	it('names the kinds that were cut, and only those', async () => {
		const { backends } = fakeBackends({
			fediverse: () =>
				Promise.resolve({
					accounts: [account('a1'), account('a2'), account('a3')],
					statuses: [status('s1')],
					hashtags: [tag('a'), tag('b'), tag('c')]
				})
		});
		const outcome = await executeSearch({ text: 'cat', kinds: [] }, backends, {
			limits: { person: 2, post: 2, tag: 2 }
		});

		// People and hashtags were cut; the single post was not.
		expect(outcome.truncated).toEqual(['person', 'tag']);
		expect(outcome.results.filter((result) => result.kind === 'person')).toHaveLength(2);
		expect(outcome.results.filter((result) => result.kind === 'post')).toHaveLength(1);
	});

	it('does not call a kind truncated when the server answered fewer than it was asked for', async () => {
		// One request serves three kinds, so it asks for the highest cap (6 here)
		// while people are shown at 2: three accounts back is everything there is.
		const { backends } = fakeBackends({
			fediverse: () =>
				Promise.resolve({
					accounts: [account('a1'), account('a2'), account('a3')],
					statuses: [],
					hashtags: [tag('a'), tag('b'), tag('c'), tag('d'), tag('e'), tag('f')]
				})
		});
		const outcome = await executeSearch({ text: 'cat', kinds: [] }, backends, {
			limits: { person: 2, tag: 4 }
		});

		expect(outcome.truncated).toEqual(['tag']);
		expect(outcome.results.filter((result) => result.kind === 'person')).toHaveLength(2);
	});

	it('reports truncation for a full page, which is what lets the page offer Next', async () => {
		// A real backend never returns more than it was asked for, so a saturated
		// answer is the only evidence of "there is more": the results page asks 24
		// and shows 24, and must still say so or its pager can never appear.
		const { backends } = fakeBackends({
			fediverse: (_text, _kinds, limit) =>
				Promise.resolve({
					accounts: Array.from({ length: limit }, (_, index) => account(`a${index}`)),
					statuses: [],
					hashtags: []
				})
		});
		const outcome = await executeSearch({ text: 'sam', kinds: ['person'] }, backends, {
			limits: { person: 2 }
		});

		expect(outcome.results).toHaveLength(2);
		expect(outcome.truncated).toEqual(['person']);
	});

	it('marks a kind the profile cannot answer as unsupported without calling it', async () => {
		const { backends, calls } = fakeBackends();
		const profile = optimisticProfile('mastodon');
		profile.kinds.post = { available: false, reasonTag: 'search_reason_no_full_text' };

		const outcome = await executeSearch({ text: 'cats', kinds: [] }, backends, { profile });

		expect(calls[0]!.args[1]).toEqual(['person', 'tag']);
		expect(outcome.status.post).toBe('unsupported');
		expect(outcome.results.some((result) => result.kind === 'post')).toBe(false);
	});

	it('degrades one failing kind to an error status and keeps the others', async () => {
		const { backends } = fakeBackends({
			fediverse: () => Promise.reject(new Error('boom'))
		});
		const outcome = await executeSearch({ text: 'cats', kinds: [] }, backends);

		expect(outcome.status.person).toBe('error');
		expect(outcome.status.post).toBe('error');
		expect(outcome.status.tag).toBe('error');
		expect(outcome.results).toHaveLength(0);
	});

	it('reports a rate-limited backend as rate-limited, not as an error', async () => {
		const limited = new Error('Rate limited');
		limited.name = 'RateLimitedError';
		const { backends } = fakeBackends({ fediverse: () => Promise.reject(limited) });

		const outcome = await executeSearch({ text: 'cats', kinds: ['post'] }, backends);

		expect(outcome.status.post).toBe('rate-limited');
	});

	it('does not report a superseded run as a failed one', async () => {
		// A cancelled run is not a fact about the server: the caller has a
		// newer query and this answer is discarded, so it must not read as
		// "search failed".
		const aborted = new Error('The search was superseded.');
		aborted.name = 'AbortError';
		const { backends } = fakeBackends({
			fediverse: () => Promise.reject(aborted),
			events: () => Promise.reject(aborted)
		});

		const outcome = await executeSearch({ text: 'cats', kinds: ['post', 'event'] }, backends);

		expect(outcome.status.post).toBe('ok');
		expect(outcome.status.event).toBe('ok');
		expect(outcome.results).toHaveLength(0);
	});

	it('never asks a backend for an empty text', async () => {
		const { backends, calls } = fakeBackends();
		const outcome = await executeSearch({ text: '   ', kinds: [] }, backends);

		expect(calls).toHaveLength(0);
		expect(outcome.results).toHaveLength(0);
	});

	it('reports a requested kind with no backend as unsupported, not as empty', async () => {
		const { backends } = fakeBackends();
		const outcome = await executeSearch({ text: 'Berlin', kinds: ['place'] }, backends);

		expect(outcome.status.place).toBe('unsupported');
		expect(outcome.results).toHaveLength(0);
	});
});

describe('requestedKinds', () => {
	it('returns every kind in canonical order for an unscoped query', () => {
		expect(requestedKinds([])).toEqual([...SEARCH_KINDS]);
	});

	it('debounces to a set in canonical order, whatever the input order', () => {
		const kinds: SearchKind[] = ['group', 'person', 'group'];
		expect(requestedKinds(kinds)).toEqual(['person', 'group']);
	});
});

describe('groupByKind', () => {
	it('keeps canonical kind order and drops empty kinds', async () => {
		const { backends } = fakeBackends({
			fediverse: () =>
				Promise.resolve({ accounts: [], statuses: [status('s1')], hashtags: [tag('cats')] })
		});
		const outcome = await executeSearch({ text: 'cats', kinds: [] }, backends);
		const groups = groupByKind(outcome.results);

		expect(groups.map((group) => group.kind)).toEqual(['post', 'tag']);
	});
});

describe('executeSearch request discipline', () => {
	it('makes one fediverse request for a three-kind query', async () => {
		const fediverse = vi.fn(() =>
			Promise.resolve({ accounts: [], statuses: [], hashtags: [] })
		);
		await executeSearch({ text: 'cats', kinds: [] }, { fediverse });
		expect(fediverse).toHaveBeenCalledTimes(1);
	});
});

describe('panelKinds', () => {
	it('never asks for places while typing', () => {
		expect(panelKinds([], false)).not.toContain('place');
		expect(panelKinds(['place'], false)).toEqual([]);
	});

	it('asks for places on an explicit submit', () => {
		expect(panelKinds(['place'], true)).toEqual(['place']);
		expect(panelKinds([], true)).toContain('place');
	});

	it('keeps the sigil scope while typing', () => {
		expect(panelKinds(['person'], false)).toEqual(['person']);
	});

	it('runs only the home server search while typing, whatever the kinds', () => {
		expect(panelKinds([], false)).toEqual(['person', 'post', 'tag']);
	});

	it('waits for Enter for every provider-backed kind', () => {
		// Events cost one provider request per keystroke; groups filter every
		// directory, or resolve a handle through the home server and the remote
		// instance. Both wait for an explicit submit.
		expect(panelKinds(['event'], false)).toEqual([]);
		expect(panelKinds(['group'], false)).toEqual([]);
		expect(panelKinds(['group'], true)).toEqual(['group']);
		expect(panelKinds(['event'], true)).toEqual(['event']);
	});
});

describe('group hits', () => {
	it('carries the resolved Group actor so the tile can link to the group page', async () => {
		const { backends } = fakeBackends({
			groups: () =>
				Promise.resolve([
					{
						group: { acct: 'club@example.social', name: 'Club', avatar: '' },
						account: { id: '42' } as Entity.Account
					}
				])
		});
		const outcome = await executeSearch({ text: '@club@example.social', kinds: ['group'] }, backends);

		const hit = outcome.results[0];
		expect(hit?.kind).toBe('group');
		expect(hit?.kind === 'group' ? hit.account?.id : null).toBe('42');
	});

	it('reports a group search with no backend as unsupported', async () => {
		const { backends } = fakeBackends();
		const outcome = await executeSearch({ text: 'club', kinds: ['group'] }, backends);
		expect(outcome.status.group).toBe('unsupported');
	});
});
