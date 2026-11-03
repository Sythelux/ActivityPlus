/**
 * Capability seam.
 *
 * The probe is an input to the parser and the executor, so it is tested here
 * through a fake transport: each interesting outcome maps to one capability
 * and one cache decision.
 */
import { describe, expect, it, vi } from 'vitest';
import {
	buildProfile,
	clearFullTextCache,
	detectFullText,
	fullTextCache,
	PROBE_QUERY,
	type FullTextCache
} from './capabilities';
import { I18nTags } from '$lib/i18n/tags';
import { SEARCH_KINDS } from './types';

function memoryCache(): FullTextCache & { writes: Array<[string, boolean]> } {
	const map = new Map<string, boolean>();
	const writes: Array<[string, boolean]> = [];
	return {
		writes,
		read: (server) => map.get(server) ?? null,
		write: (server, value) => {
			writes.push([server, value]);
			map.set(server, value);
		}
	};
}

function httpError(status: number): Error {
	const error = new Error(`HTTP ${status}`);
	(error as Error & { status: number }).status = status;
	return error;
}

describe('detectFullText', () => {
	it('reads an operator rejection as full-text ON and caches it', async () => {
		const cache = memoryCache();
		const answer = await detectFullText('https://a.example', {
			cache,
			transport: () => Promise.reject(httpError(422))
		});

		expect(answer).toBe(true);
		expect(cache.writes).toEqual([['https://a.example', true]]);
	});

	it('reads a normal success as full-text OFF and caches it', async () => {
		const cache = memoryCache();
		const answer = await detectFullText('https://a.example', {
			cache,
			transport: () => Promise.resolve({ statuses: [] })
		});

		expect(answer).toBe(false);
		expect(cache.writes).toEqual([['https://a.example', false]]);
	});

	it('treats an unauthorised answer as unknown and caches nothing', async () => {
		const cache = memoryCache();
		const answer = await detectFullText('https://a.example', {
			cache,
			transport: () => Promise.reject(httpError(401))
		});

		expect(answer).toBeNull();
		expect(cache.writes).toHaveLength(0);
	});

	it('treats a transport failure as unknown and caches nothing', async () => {
		const cache = memoryCache();
		const answer = await detectFullText('https://a.example', {
			cache,
			transport: () => Promise.reject(new TypeError('network down'))
		});

		expect(answer).toBeNull();
		expect(cache.writes).toHaveLength(0);
	});

	it('treats a rate-limited or failing probe as unknown and caches nothing', async () => {
		for (const status of [429, 500, 503]) {
			const cache = memoryCache();
			const answer = await detectFullText('https://a.example', {
				cache,
				transport: () => Promise.reject(httpError(status))
			});

			expect(answer, String(status)).toBeNull();
			expect(cache.writes, String(status)).toHaveLength(0);
		}
	});

	it('skips the probe entirely when logged out', async () => {
		const transport = vi.fn(() => Promise.resolve({}));
		const answer = await detectFullText('https://a.example', {
			cache: memoryCache(),
			loggedIn: false,
			transport
		});

		expect(answer).toBeNull();
		expect(transport).not.toHaveBeenCalled();
	});

	it('answers from the cache without probing', async () => {
		const cache = memoryCache();
		cache.write('https://a.example', true);
		const transport = vi.fn(() => Promise.resolve({}));

		const answer = await detectFullText('https://a.example', { cache, transport });

		expect(answer).toBe(true);
		expect(transport).not.toHaveBeenCalled();
	});

	it('probes with an operator-only status query', async () => {
		const transport = vi.fn(() => Promise.reject(httpError(422)));
		await detectFullText('https://a.example', { cache: memoryCache(), transport });
		expect(transport).toHaveBeenCalledWith(PROBE_QUERY);
	});

	it('forgets a per-server answer after a day', () => {
		vi.useFakeTimers();
		try {
			vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
			clearFullTextCache();
			fullTextCache.write('https://ttl.example', true);
			expect(fullTextCache.read('https://ttl.example')).toBe(true);

			vi.setSystemTime(new Date('2026-01-01T23:00:00Z'));
			expect(fullTextCache.read('https://ttl.example')).toBe(true);

			vi.setSystemTime(new Date('2026-01-02T01:00:01Z'));
			expect(fullTextCache.read('https://ttl.example')).toBeNull();
		} finally {
			clearFullTextCache();
			vi.useRealTimers();
		}
	});
});

describe('buildProfile', () => {
	const providers = {
		eventProviders: false,
		groupProviders: false,
		mapsProvider: false,
		loggedIn: true
	};

	it('offers every operator on Mastodon with full text', () => {
		const profile = buildProfile({ software: 'mastodon', fullText: true, ...providers });
		expect(profile.syntax).toBe('mastodon');
		expect(profile.kinds.post.available).toBe(true);
		expect(profile.forwardedPrefixes).toHaveLength(8);
	});

	it('greys the post side when the server has full-text switched off', () => {
		const profile = buildProfile({ software: 'mastodon', fullText: false, ...providers });
		expect(profile.kinds.post).toEqual({
			available: false,
			reasonTag: I18nTags.search.reason_no_full_text
		});
		expect(profile.kinds.person.available).toBe(true);
		expect(profile.kinds.tag.available).toBe(true);
	});

	it('never blocks search on an unknown full-text answer', () => {
		const profile = buildProfile({ software: 'mastodon', fullText: null, ...providers });
		expect(profile.kinds.post.available).toBe(true);
	});

	it('keeps GoToSocial post search with its own-posts note', () => {
		const profile = buildProfile({ software: 'gotosocial', fullText: null, ...providers });
		expect(profile.syntax).toBe('from-only');
		expect(profile.forwardedPrefixes).toEqual(['from']);
		expect(profile.kinds.post).toEqual({
			available: true,
			noteTag: I18nTags.search.note_gts_own_posts
		});
	});

	it('records that Pleroma searches public posts with websearch syntax', () => {
		const profile = buildProfile({ software: 'pleroma', fullText: null, ...providers });
		expect(profile.syntax).toBe('websearch');
		expect(profile.forwardedPrefixes).toEqual([]);
		expect(profile.kinds.post.noteTag).toBe(I18nTags.search.note_pleroma_public);
	});

	it('has no post search on Pixelfed', () => {
		const profile = buildProfile({ software: 'pixelfed', fullText: true, ...providers });
		expect(profile.kinds.post.available).toBe(false);
		expect(profile.kinds.post.reasonTag).toBe(I18nTags.search.reason_no_status_search);
	});

	it('greys event, place and group search without their providers, with the real reason', () => {
		const profile = buildProfile({ software: 'mastodon', fullText: true, ...providers });
		expect(profile.kinds.event.reasonTag).toBe(I18nTags.search.reason_no_event_provider);
		expect(profile.kinds.place.reasonTag).toBe(I18nTags.search.reason_no_maps_provider);
		expect(profile.kinds.group.reasonTag).toBe(I18nTags.search.reason_no_group_providers);
	});

	it('opens the provider kinds once a provider is configured', () => {
		const profile = buildProfile({
			software: 'mastodon',
			fullText: true,
			eventProviders: true,
			groupProviders: true,
			mapsProvider: true,
			loggedIn: true
		});
		expect(profile.kinds.event.available).toBe(true);
		expect(profile.kinds.place.available).toBe(true);
		expect(profile.kinds.group.available).toBe(true);
	});

	it('treats an unrecognised server as Mastodon-shaped', () => {
		const profile = buildProfile({ software: 'something-new', fullText: null, ...providers });
		expect(profile.syntax).toBe('mastodon');
		expect(profile.forwardedPrefixes).toHaveLength(8);
	});

	it('refuses every kind with the sign-in reason when nobody is signed in', () => {
		// The search endpoint needs a token: a logged-out visitor must be told that
		// instead of being sent a request that can only fail.
		const profile = buildProfile({ software: 'mastodon', fullText: null, ...providers, loggedIn: false });

		for (const kind of SEARCH_KINDS) {
			expect(profile.kinds[kind], kind).toEqual({
				available: false,
				reasonTag: I18nTags.search.reason_sign_in
			});
		}
	});
});
