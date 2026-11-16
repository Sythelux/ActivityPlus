import { describe, expect, it } from 'vitest';
import type { Entity } from 'megalodon';
import {
	buildCatchUp,
	classifyStatus,
	completenessOf,
	parseCatchUp,
	rowFromStatus,
	windowCutoff,
	windowMs,
	type CatchUpRow,
	type FetchOutcome
} from './model';

const NOW = Date.parse('2026-11-16T12:00:00Z');
const MIN = 60_000;

const done: FetchOutcome = { reachedCutoff: true, exhausted: false, budgetHit: false, failed: false };
const dry: FetchOutcome = { reachedCutoff: false, exhausted: true, budgetHit: false, failed: false };
const budget: FetchOutcome = { reachedCutoff: false, exhausted: false, budgetHit: true, failed: false };
const failed: FetchOutcome = { reachedCutoff: false, exhausted: false, budgetHit: false, failed: true };

function row(id: string, minutesAgo: number, actor = 'a', over: Partial<CatchUpRow> = {}): CatchUpRow {
	return {
		id,
		postKey: `post-${id}`,
		at: NOW - minutesAgo * MIN,
		kind: 'original',
		actorId: actor,
		actorName: actor.toUpperCase(),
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

describe('window arithmetic', () => {
	it('parses all three steps and rejects the rest', () => {
		expect(parseCatchUp('1h')).toBe('1h');
		expect(parseCatchUp('6h')).toBe('6h');
		expect(parseCatchUp('12h')).toBe('12h');
		expect(parseCatchUp('2h')).toBe('2h');
		expect(parseCatchUp('8h')).toBe('8h');
		expect(parseCatchUp('0h')).toBeNull();
		expect(parseCatchUp('13h')).toBeNull();
		expect(parseCatchUp('06h')).toBeNull();
		expect(parseCatchUp('1.5h')).toBeNull();
		expect(parseCatchUp('abc')).toBeNull();
		expect(parseCatchUp('')).toBeNull();
		expect(parseCatchUp(null)).toBeNull();
	});
	it('turns a step into a cutoff', () => {
		expect(windowMs('12h')).toBe(12 * 3_600_000);
		expect(windowCutoff(NOW, '1h')).toBe(NOW - 3_600_000);
	});
});

describe('classification', () => {
	it('calls a boost a boost even when its target is a reply', () => {
		const inner = status({ in_reply_to_id: '9' });
		expect(classifyStatus(status({ reblog: inner }))).toBe('boost');
	});
	it('calls a post with a parent a reply, and the rest original', () => {
		expect(classifyStatus(status({ in_reply_to_id: '9' }))).toBe('reply');
		expect(classifyStatus(status({ in_reply_to_id: '9', in_reply_to_account_id: 'other' }))).toBe('reply');
		// A reply to your own post continues your thread: an original, not a conversation.
		expect(classifyStatus(status({ in_reply_to_id: '9', in_reply_to_account_id: 'acc' }))).toBe('original');
		expect(classifyStatus(status({}))).toBe('original');
	});
	it('attributes a boost to the booster and keys it by the boosted post', () => {
		const inner = status({ id: '7', uri: 'https://o/7', account: { id: 'author', username: 'au' } });
		const r = rowFromStatus(status({ id: '8', uri: 'https://x/8', reblog: inner }))!;
		expect(r.actorId).toBe('acc');
		expect(r.postKey).toBe('https://o/7');
		expect(r.replyToActorId).toBeNull();
	});
	it('drops a status with an unreadable time', () => {
		expect(rowFromStatus(status({ created_at: 'nope' }))).toBeNull();
	});
});

describe('the window', () => {
	it('keeps rows inside it, including the boundary, and drops older ones', () => {
		const view = buildCatchUp({
			rows: [row('1', 10), row('2', 60), row('3', 61)],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows.map((r) => r.id)).toEqual(['1', '2']);
		expect(view.postCount).toBe(2);
	});
	it('drops rows from the future of the visit: it is a query, not a subscription', () => {
		const view = buildCatchUp({
			rows: [row('1', 10), row('late', -5)],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows.map((r) => r.id)).toEqual(['1']);
	});
	it('orders newest first and breaks time ties by id', () => {
		const view = buildCatchUp({
			rows: [row('9', 30), row('10', 30), row('5', 5)],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows.map((r) => r.id)).toEqual(['5', '10', '9']);
	});
	it('shows one row per post, the newest appearance', () => {
		const view = buildCatchUp({
			rows: [
				row('a', 40, 'x', { postKey: 'p' }),
				row('b', 10, 'y', { postKey: 'p', kind: 'boost' })
			],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.rows.map((r) => r.id)).toEqual(['b']);
	});
	it('reports the covered range', () => {
		const view = buildCatchUp({ rows: [row('1', 50), row('2', 10)], outcome: done, window: '1h', now: NOW });
		expect(view.range).toEqual({ from: NOW - 50 * MIN, to: NOW - 10 * MIN });
		expect(buildCatchUp({ rows: [], outcome: done, window: '1h', now: NOW }).range).toBeNull();
	});
});

describe('per-person counts', () => {
	it('counts rows per actor, most first, name as the tiebreak', () => {
		const view = buildCatchUp({
			rows: [row('1', 1, 'b'), row('2', 2, 'a'), row('3', 3, 'c'), row('4', 4, 'c')],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.people.map((p) => [p.id, p.count])).toEqual([
			['c', 2],
			['a', 1],
			['b', 1]
		]);
		expect(view.peopleCount).toBe(3);
	});
	it('does not count rows the window dropped', () => {
		const view = buildCatchUp({
			rows: [row('1', 5, 'a'), row('2', 300, 'a'), row('3', 400, 'z')],
			outcome: done,
			window: '1h',
			now: NOW
		});
		expect(view.people).toHaveLength(1);
		expect(view.people[0].count).toBe(1);
	});
});

describe('completeness', () => {
	it('is complete when the cutoff was reached or the stream ran dry', () => {
		expect(completenessOf(done, null).complete).toBe(true);
		expect(completenessOf(dry, null).complete).toBe(true);
	});
	it('is partial on budget or error, naming the reason and what was seen', () => {
		expect(completenessOf(budget, 5)).toEqual({ complete: false, reason: 'budget', coveredFrom: 5 });
		expect(completenessOf(failed, 5).reason).toBe('error');
	});
	it('only calls an empty set empty when the walk finished', () => {
		expect(buildCatchUp({ rows: [], outcome: done, window: '1h', now: NOW }).empty).toBe(true);
		expect(buildCatchUp({ rows: [], outcome: budget, window: '1h', now: NOW }).empty).toBe(false);
	});
	it('reports coveredFrom from the oldest row read, even one outside the window', () => {
		const view = buildCatchUp({ rows: [row('1', 10), row('2', 200)], outcome: done, window: '1h', now: NOW });
		expect(view.completeness.coveredFrom).toBe(NOW - 200 * MIN);
	});
});

describe('a list is its own set', () => {
	it('counts only the rows it is given, per scope', () => {
		const family = [row('1', 10, 'mum'), row('2', 20, 'mum'), row('3', 30, 'dad')];
		const friends = [row('4', 15, 'sam')];
		const a = buildCatchUp({ rows: family, outcome: done, window: '1h', now: NOW });
		const b = buildCatchUp({ rows: friends, outcome: done, window: '12h', now: NOW });
		expect(a.postCount).toBe(3);
		expect(a.peopleCount).toBe(2);
		expect(a.people[0]).toMatchObject({ id: 'mum', count: 2 });
		expect(b.postCount).toBe(1);
		expect(b.peopleCount).toBe(1);
	});
	it('holds a different window per list without either leaking', () => {
		const rows = [row('1', 30, 'a'), row('2', 300, 'a')];
		expect(buildCatchUp({ rows, outcome: done, window: '1h', now: NOW }).postCount).toBe(1);
		expect(buildCatchUp({ rows, outcome: done, window: '8h', now: NOW }).postCount).toBe(2);
	});
	it('takes the configured middle as a window', () => {
		expect(windowMs('8h')).toBe(8 * 3_600_000);
		expect(windowCutoff(NOW, '8h')).toBe(NOW - 8 * 3_600_000);
	});
});
