import { describe, expect, it } from 'vitest';
import type { Entity } from 'megalodon';
import { applyFacet, facetCounts, facetOf } from './facets';
import { buildCatchUp, classifyStatus, rowFromStatus, type CatchUpRow, type FetchOutcome } from './model';

const NOW = Date.parse('2026-11-16T12:00:00Z');
const MIN = 60_000;
const done: FetchOutcome = { reachedCutoff: true, exhausted: false, budgetHit: false, failed: false };

function row(id: string, minutesAgo: number, over: Partial<CatchUpRow> = {}): CatchUpRow {
	return {
		id,
		postKey: `post-${id}`,
		at: NOW - minutesAgo * MIN,
		kind: 'original',
		actorId: 'a',
		actorName: 'A',
		actorAvatar: '',
		replyToActorId: null,
		payload: null,
		...over
	};
}

function status(over: Record<string, unknown>): Entity.Status {
	return {
		id: '1',
		uri: 'https://x/1',
		created_at: new Date(NOW - 5 * MIN).toISOString(),
		account: { id: 'acc', username: 'u', display_name: 'U', avatar: 'av' },
		in_reply_to_id: null,
		in_reply_to_account_id: null,
		reblog: null,
		...over
	} as unknown as Entity.Status;
}

describe('facet assignment', () => {
	it('puts a boosted reply in Boosts only: boost beats reply', () => {
		const inner = status({ id: '7', uri: 'o/7', in_reply_to_id: '3' });
		const boosted = status({ id: '8', reblog: inner });
		expect(classifyStatus(boosted)).toBe('boost');
		const r = rowFromStatus(boosted)!;
		const counts = facetCounts([r]);
		expect(counts).toEqual({ all: 1, original: 0, reply: 0, boost: 1 });
	});
	it('a reply is a Reply and a plain post is Original', () => {
		expect(facetOf(rowFromStatus(status({ in_reply_to_id: '2' }))!)).toBe('reply');
		expect(facetOf(rowFromStatus(status({}))!)).toBe('original');
	});
});

describe('facet counts and narrowing', () => {
	const rows = [
		row('1', 1),
		row('2', 2, { kind: 'reply' }),
		row('3', 3, { kind: 'boost' }),
		row('4', 4, { kind: 'boost' }),
		row('5', 5)
	];
	it('counts every row in exactly one bucket', () => {
		const c = facetCounts(rows);
		expect(c).toEqual({ all: 5, original: 2, reply: 1, boost: 2 });
		expect(c.original + c.reply + c.boost).toBe(c.all);
	});
	it('narrows to a facet keeping order, and All keeps everything', () => {
		expect(applyFacet(rows, 'boost').map((r) => r.id)).toEqual(['3', '4']);
		expect(applyFacet(rows, 'original').map((r) => r.id)).toEqual(['1', '5']);
		expect(applyFacet(rows, 'all')).toHaveLength(5);
	});
	it('does not mutate its input', () => {
		const copy = [...rows];
		applyFacet(rows, 'reply');
		expect(rows).toEqual(copy);
	});
});

describe('repeat boosts collapse', () => {
	const inner = status({ id: '7', uri: 'o/7' });
	const boostBy = (id: string, acc: string, minutesAgo: number) =>
		rowFromStatus(
			status({
				id,
				uri: `b/${id}`,
				created_at: new Date(NOW - minutesAgo * MIN).toISOString(),
				account: { id: acc, username: acc, display_name: acc.toUpperCase(), avatar: '' },
				reblog: inner
			})
		)!;
	it('three boosts of one post are one row, one count, three boosters', () => {
		const view = buildCatchUp({
			rows: [boostBy('b1', 'x', 30), boostBy('b2', 'y', 20), boostBy('b3', 'z', 10)],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows).toHaveLength(1);
		expect(facetCounts(view.rows).boost).toBe(1);
		expect(view.rows[0].id).toBe('b3');
		expect(view.rows[0].boosters!.map((b) => b.id)).toEqual(['z', 'y', 'x']);
	});
	it('the same person boosting twice is listed once', () => {
		const view = buildCatchUp({
			rows: [boostBy('b1', 'x', 30), boostBy('b2', 'x', 10)],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows[0].boosters!.map((b) => b.id)).toEqual(['x']);
	});
	it('an original with no boosts has an empty booster list', () => {
		const view = buildCatchUp({ rows: [row('1', 5)], outcome: done, window: '1h', now: NOW });
		expect(view.rows[0].boosters).toEqual([]);
	});
});
