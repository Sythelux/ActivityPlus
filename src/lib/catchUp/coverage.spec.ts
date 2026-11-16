import { describe, expect, it } from 'vitest';
import { buildCatchUp, type CatchUpRow, type FetchOutcome } from './model';
import { coverageOf, emptyKindOf, parseReconciled, recordReconciled } from './coverage';

const NOW = Date.parse('2026-11-16T20:00:00Z');
const MIN = 60_000;
const done: FetchOutcome = { reachedCutoff: true, exhausted: false, budgetHit: false, failed: false };
const budget: FetchOutcome = { reachedCutoff: false, exhausted: false, budgetHit: true, failed: false };
const failed: FetchOutcome = { reachedCutoff: false, exhausted: false, budgetHit: false, failed: true };
const row = (id: string, minAgo: number): CatchUpRow => ({
	id, postKey: id, at: NOW - minAgo * MIN, kind: 'original', actorId: 'a', actorName: 'A',
	actorAvatar: '', replyToActorId: null, payload: null
});
const build = (rows: CatchUpRow[], outcome: FetchOutcome) =>
	buildCatchUp({ rows, outcome, window: '1h', now: NOW });

describe('coverageOf', () => {
	it('states the whole window when complete, without a caveat', () => {
		const v = build([row('1', 10)], done);
		expect(coverageOf(v, NOW)).toEqual({ kind: 'complete', from: NOW - 60 * MIN, to: NOW });
	});
	it('states where we saw from when the walk stopped early', () => {
		const v = build([row('1', 5), row('2', 20)], budget);
		expect(coverageOf(v, NOW)).toEqual({ kind: 'partial', reason: 'budget', from: NOW - 20 * MIN, to: NOW });
	});
	it('never reports coverage earlier than the window start', () => {
		const v = build([row('1', 5), row('2', 90)], failed);
		const c = coverageOf(v, NOW);
		expect(c.kind).toBe('partial');
		if (c.kind === 'partial') expect(c.from).toBe(NOW - 60 * MIN);
	});
	it('is unknown when nothing was read', () => {
		expect(coverageOf(build([], failed), NOW)).toEqual({ kind: 'unknown', reason: 'error' });
	});
});

describe('emptyKindOf', () => {
	it('is caught-up only when the walk finished and found nothing', () => {
		expect(emptyKindOf(build([], done))).toBe('caught-up');
		expect(emptyKindOf(build([], { ...done, reachedCutoff: false, exhausted: true }))).toBe('caught-up');
	});
	it('never says caught-up when we could not look', () => {
		expect(emptyKindOf(build([], budget))).toBe('unreadable');
		expect(emptyKindOf(build([], failed))).toBe('unreadable');
	});
	it('is none when there are posts', () => {
		expect(emptyKindOf(build([row('1', 5)], budget))).toBe('none');
	});
});

describe('reconciliation records', () => {
	it('records per scope and never moves backwards', () => {
		let m = recordReconciled({}, 'home', 100);
		m = recordReconciled(m, 'local', 50);
		expect(m).toEqual({ home: 100, local: 50 });
		expect(recordReconciled(m, 'home', 90)).toBe(m);
		expect(recordReconciled(m, 'home', 200).home).toBe(200);
	});
	it('parses defensively', () => {
		expect(parseReconciled(null)).toEqual({});
		expect(parseReconciled('nope')).toEqual({});
		expect(parseReconciled('[1]')).toEqual({});
		expect(parseReconciled('{"home":5,"x":"y"}')).toEqual({ home: 5 });
	});
});
