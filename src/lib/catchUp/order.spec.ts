import { describe, expect, it } from 'vitest';
import {
	DEFAULT_VIEW_STATE,
	arrange,
	density,
	groupByAuthor,
	isDefaultOrder,
	isDefaultView,
	sortRows
} from './order';
import type { CatchUpRow } from './model';

const NOW = Date.parse('2026-11-16T12:00:00Z');
const MIN = 60_000;

function row(
	id: string,
	minutesAgo: number,
	stats: Partial<{ replies: number; likes: number; boosts: number; postedMinutesAgo: number }> = {},
	over: Partial<CatchUpRow> = {}
): CatchUpRow {
	return {
		id,
		postKey: `post-${id}`,
		at: NOW - minutesAgo * MIN,
		kind: 'original',
		actorId: 'a',
		actorName: 'A',
		actorAvatar: '',
		replyToActorId: null,
		stats: {
			replies: stats.replies ?? 0,
			likes: stats.likes ?? 0,
			boosts: stats.boosts ?? 0,
			postedAt: NOW - (stats.postedMinutesAgo ?? minutesAgo) * MIN
		},
		payload: null,
		...over
	};
}
const ids = (rows: CatchUpRow[]) => rows.map((r) => r.id);

describe('sort keys', () => {
	const rows = [
		row('1', 10, { replies: 5, likes: 1, boosts: 9 }),
		row('2', 20, { replies: 1, likes: 7, boosts: 2 }),
		row('3', 30, { replies: 3, likes: 4, boosts: 5 })
	];
	it('date: newest first descending, oldest first ascending', () => {
		expect(ids(sortRows(rows, 'date', 'desc', NOW))).toEqual(['1', '2', '3']);
		expect(ids(sortRows(rows, 'date', 'asc', NOW))).toEqual(['3', '2', '1']);
	});
	it('replies both directions', () => {
		expect(ids(sortRows(rows, 'replies', 'desc', NOW))).toEqual(['1', '3', '2']);
		expect(ids(sortRows(rows, 'replies', 'asc', NOW))).toEqual(['2', '3', '1']);
	});
	it('likes both directions', () => {
		expect(ids(sortRows(rows, 'likes', 'desc', NOW))).toEqual(['2', '3', '1']);
		expect(ids(sortRows(rows, 'likes', 'asc', NOW))).toEqual(['1', '3', '2']);
	});
	it('boosts both directions', () => {
		expect(ids(sortRows(rows, 'boosts', 'desc', NOW))).toEqual(['1', '3', '2']);
		expect(ids(sortRows(rows, 'boosts', 'asc', NOW))).toEqual(['2', '3', '1']);
	});
	it('density both directions', () => {
		const d = [
			row('old', 600, { likes: 12 }), // 12 over 10h = 1.2/h
			row('new', 60, { likes: 6 }), // 6 over 1h = 6/h
			row('mid', 180, { likes: 9 }) // 9 over 3h = 3/h
		];
		expect(ids(sortRows(d, 'density', 'desc', NOW))).toEqual(['new', 'mid', 'old']);
		expect(ids(sortRows(d, 'density', 'asc', NOW))).toEqual(['old', 'mid', 'new']);
	});
	it('rows without stats read as zero', () => {
		const bare = { ...row('x', 5), stats: undefined };
		expect(density(bare, NOW)).toBe(0);
	});
});

describe('density definition', () => {
	it('is engagement per hour since the post, not the boost, was written', () => {
		const boosted = row('b', 5, { replies: 1, likes: 2, boosts: 3, postedMinutesAgo: 120 });
		expect(density(boosted, NOW)).toBeCloseTo(3, 10); // 6 over 2h
	});
	it('floors the age at 15 minutes', () => {
		const fresh = row('f', 0, { likes: 1 });
		expect(density(fresh, NOW)).toBeCloseTo(4, 10); // 1 over 0.25h
	});
});

describe('tiebreak and stability', () => {
	const rows = [
		row('1', 30, { likes: 2 }),
		row('2', 10, { likes: 2 }),
		row('3', 20, { likes: 2 }),
		row('4', 40, { likes: 9 })
	];
	it('equal values fall back to newest first, in either direction', () => {
		expect(ids(sortRows(rows, 'likes', 'desc', NOW))).toEqual(['4', '2', '3', '1']);
		expect(ids(sortRows(rows, 'likes', 'asc', NOW))).toEqual(['2', '3', '1', '4']);
	});
	it('is independent of input order', () => {
		const a = ids(sortRows(rows, 'likes', 'desc', NOW));
		const b = ids(sortRows([...rows].reverse(), 'likes', 'desc', NOW));
		expect(b).toEqual(a);
	});
	it('equal instants fall back to the id', () => {
		const tie = [row('2', 5), row('10', 5), row('9', 5)];
		expect(ids(sortRows(tie, 'date', 'desc', NOW))).toEqual(['10', '9', '2']);
	});
	it('does not mutate its input', () => {
		const copy = [...rows];
		sortRows(rows, 'likes', 'asc', NOW);
		expect(rows).toEqual(copy);
	});
});

describe('grouping by author', () => {
	const rows = [
		row('1', 1, {}, { actorId: 'p', actorName: 'Pia' }),
		row('2', 2, {}, { actorId: 'q', actorName: 'Quin' }),
		row('3', 3, {}, { actorId: 'q', actorName: 'Quin' }),
		row('4', 4, {}, { actorId: 'r', actorName: 'Ada' }),
		row('5', 5, {}, { actorId: 'q', actorName: 'Quin' })
	];
	it('makes one block per person, biggest first, name as tiebreak', () => {
		const blocks = groupByAuthor(rows);
		expect(blocks.map((b) => [b.id, b.rows.length])).toEqual([
			['q', 3],
			['r', 1],
			['p', 1]
		]);
	});
	it('keeps the given order inside a block', () => {
		expect(ids(groupByAuthor(rows)[0].rows)).toEqual(['2', '3', '5']);
	});
	it('every row lands in exactly one block', () => {
		const all = groupByAuthor(rows).flatMap((b) => ids(b.rows));
		expect(all.sort()).toEqual(['1', '2', '3', '4', '5']);
	});
});

describe('arrange', () => {
	const rows = [
		row('1', 1, { likes: 1 }, { actorId: 'p', actorName: 'Pia' }),
		row('2', 2, { likes: 8 }, { actorId: 'q', actorName: 'Quin', kind: 'reply' }),
		row('3', 3, { likes: 3 }, { actorId: 'q', actorName: 'Quin' })
	];
	it('the default state reads chronologically with no blocks', () => {
		const out = arrange(rows, DEFAULT_VIEW_STATE, NOW);
		expect(ids(out.rows)).toEqual(['1', '2', '3']);
		expect(out.blocks).toBeNull();
	});
	it('facet narrows before grouping, so block counts follow the facet', () => {
		const out = arrange(rows, { ...DEFAULT_VIEW_STATE, facet: 'reply', group: 'authors' }, NOW);
		expect(out.blocks!.map((b) => [b.id, b.rows.length])).toEqual([['q', 1]]);
	});
	it('sort applies inside author blocks and flattens in block order', () => {
		const out = arrange(rows, { ...DEFAULT_VIEW_STATE, sort: 'likes', group: 'authors' }, NOW);
		expect(ids(out.rows)).toEqual(['2', '3', '1']);
	});
	it('switching back to date and none restores chronological reading', () => {
		const sorted = arrange(rows, { ...DEFAULT_VIEW_STATE, sort: 'likes', group: 'authors' }, NOW);
		const back = arrange(rows, DEFAULT_VIEW_STATE, NOW);
		expect(ids(back.rows)).toEqual(['1', '2', '3']);
		expect(ids(sorted.rows)).not.toEqual(ids(back.rows));
	});
});

describe('default-state detection', () => {
	it('flags any departure from date, descending, ungrouped', () => {
		expect(isDefaultOrder(DEFAULT_VIEW_STATE)).toBe(true);
		expect(isDefaultOrder({ ...DEFAULT_VIEW_STATE, dir: 'asc' })).toBe(false);
		expect(isDefaultOrder({ ...DEFAULT_VIEW_STATE, sort: 'likes' })).toBe(false);
		expect(isDefaultOrder({ ...DEFAULT_VIEW_STATE, group: 'authors' })).toBe(false);
	});
	it('counts the facet for the whole view but not for the order', () => {
		const narrowed = { ...DEFAULT_VIEW_STATE, facet: 'boost' as const };
		expect(isDefaultOrder(narrowed)).toBe(true);
		expect(isDefaultView(narrowed)).toBe(false);
		expect(isDefaultView(DEFAULT_VIEW_STATE)).toBe(true);
	});
});
