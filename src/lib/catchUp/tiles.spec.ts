import { describe, expect, it } from 'vitest';
import type { Entity } from 'megalodon';
import { buildCatchUp, rowFromStatus, type CatchUpRow, type FetchOutcome } from './model';
import { elsewhereOf, facePile, placeTiles, tagsInWindow } from './tiles';

const NOW = Date.parse('2026-11-16T12:00:00Z');
const MIN = 60_000;
const done: FetchOutcome = { reachedCutoff: true, exhausted: false, budgetHit: false, failed: false };

function status(id: string, minutesAgo: number, actor: string, tags: string[] = [], over: Record<string, unknown> = {}): Entity.Status {
	return {
		id,
		uri: `https://x.example/${id}`,
		created_at: new Date(NOW - minutesAgo * MIN).toISOString(),
		in_reply_to_id: null,
		in_reply_to_account_id: null,
		reblog: null,
		account: { id: actor, display_name: actor.toUpperCase(), username: actor, avatar: '' },
		tags: tags.map((name) => ({ name, url: '' })),
		replies_count: 0,
		favourites_count: 0,
		reblogs_count: 0,
		...over
	} as unknown as Entity.Status;
}

function rowsOf(list: Entity.Status[]): CatchUpRow<Entity.Status>[] {
	return list.map((s) => rowFromStatus(s)!);
}

describe('people in the window (per-person counts)', () => {
	it('lists each person once with their post count, most first, boosts to the booster', () => {
		const rows = rowsOf([
			status('1', 5, 'ann'),
			status('2', 6, 'bob'),
			status('3', 7, 'ann'),
			status('4', 8, 'cy'),
			status('5', 9, 'ann'),
			status('6', 10, 'bob', [], { reblog: status('9', 600, 'zed') })
		]);
		const view = buildCatchUp({ rows, outcome: done, window: '12h', now: NOW });
		expect(view.people.map((p) => [p.id, p.count])).toEqual([
			['ann', 3],
			['bob', 2],
			['cy', 1]
		]);
		expect(view.peopleCount).toBe(3);
		expect(view.people.reduce((n, p) => n + p.count, 0)).toBe(view.postCount);
	});
});

describe('trending tags', () => {
	const tags = (r: CatchUpRow<Entity.Status>) => r.payload.tags.map((t) => t.name);
	it('counts posts per tag once per post, case-insensitively, most first', () => {
		const rows = rowsOf([
			status('1', 1, 'a', ['Hike', 'hike', 'Run']),
			status('2', 2, 'b', ['hike']),
			status('3', 3, 'c', ['run']),
			status('4', 4, 'd', ['Zed'])
		]);
		expect(tagsInWindow(rows, tags).map((t) => [t.name, t.count])).toEqual([
			['Hike', 2],
			['Run', 2],
			['Zed', 1]
		]);
	});
	it('is empty when the window used no tags', () => {
		expect(tagsInWindow(rowsOf([status('1', 1, 'a')]), tags)).toEqual([]);
	});
});

describe('placing tiles among the posts', () => {
	const rows = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}` }));
	const shape = (items: ReturnType<typeof placeTiles<{ id: string }>>) =>
		items.map((i) => (i.kind === 'tile' ? i.tile : i.row.id)).join(',');
	it('puts the list first, trending after three posts, across after six', () => {
		expect(shape(placeTiles(rows, ['list', 'trending', 'across']))).toBe(
			'list,r0,r1,r2,trending,r3,r4,r5,across,r6,r7'
		);
	});
	it('keeps tile order and every tile when there are few posts', () => {
		expect(shape(placeTiles(rows.slice(0, 1), ['list', 'trending', 'across']))).toBe('list,r0,trending,across');
		expect(shape(placeTiles([], ['across', 'list']))).toBe('list,across');
	});
	it('places nothing that was not asked for', () => {
		expect(shape(placeTiles(rows.slice(0, 2), []))).toBe('r0,r1');
	});
});

describe('face pile overflow', () => {
	const people = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: '', count: 10 - i }));
	it('shows everyone when they fit', () => {
		expect(facePile(people.slice(0, 5), 8, false)).toEqual({ shown: people.slice(0, 5), hidden: 0 });
	});
	it('reserves the last slot for the overflow and counts who is hidden', () => {
		const pile = facePile(people, 8, false);
		expect(pile.shown).toHaveLength(7);
		expect(pile.hidden).toBe(3);
	});
	it('shows all when expanded', () => {
		expect(facePile(people, 8, true)).toEqual({ shown: people, hidden: 0 });
	});
});

describe('what is waiting elsewhere', () => {
	const cutoff = NOW - 60 * MIN;
	const key = (s: Entity.Status) => rowFromStatus(s)!.postKey;
	it('counts window posts the list does not hold, once each', () => {
		const inList = status('1', 5, 'a');
		const home = [inList, status('2', 6, 'b'), status('3', 7, 'c'), status('4', 120, 'd')];
		expect(elsewhereOf(home, new Set([key(inList)]), cutoff, NOW)).toEqual({ count: 2, approximate: false });
	});
	it('is a floor when the page never reached the cutoff', () => {
		const home = [status('2', 6, 'b'), status('3', 7, 'c')];
		expect(elsewhereOf(home, new Set(), cutoff, NOW)).toEqual({ count: 2, approximate: true });
	});
	it('ignores posts from after the visit began and counts a repeated post once', () => {
		const home = [status('9', -5, 'x'), status('2', 6, 'b'), status('2', 6, 'b'), status('0', 90, 'z')];
		expect(elsewhereOf(home, new Set(), cutoff, NOW)).toEqual({ count: 1, approximate: false });
	});
});
