import { describe, expect, it, vi } from 'vitest';
import type { Entity } from 'megalodon';
import { walkBackTo } from './source';

const NOW = Date.parse('2026-11-16T12:00:00Z');
const MIN = 60_000;
const s = (id: string, minutesAgo: number) =>
	({ id, created_at: new Date(NOW - minutesAgo * MIN).toISOString() }) as Entity.Status;
const cutoff = NOW - 60 * MIN;

describe('walkBackTo', () => {
	it('stops once a page reaches the cutoff and asks for nothing further', async () => {
		const pages = [[s('3', 10), s('2', 30)], [s('1', 70)], [s('0', 90)]];
		const fetchPage = vi.fn(async () => pages.shift()!);
		const r = await walkBackTo(fetchPage, cutoff);
		expect(fetchPage).toHaveBeenCalledTimes(2);
		expect(fetchPage).toHaveBeenLastCalledWith('2');
		expect(r.outcome.reachedCutoff).toBe(true);
		expect(r.statuses.map((x) => x.id)).toEqual(['3', '2', '1']);
	});
	it('reports exhaustion on an empty or all-duplicate page', async () => {
		const first = [s('2', 10)];
		const pages = [first, first];
		const r = await walkBackTo(async () => pages.shift()!, cutoff);
		expect(r.outcome.exhausted).toBe(true);
		expect(r.statuses).toHaveLength(1);
	});
	it('stops on its page budget', async () => {
		let n = 0;
		const r = await walkBackTo(async () => [s(String(++n), 1)], cutoff, { maxPages: 3 });
		expect(r.outcome.budgetHit).toBe(true);
		expect(r.statuses).toHaveLength(3);
	});
	it('stops when the gate is paused, keeping what it has', async () => {
		let calls = 0;
		const r = await walkBackTo(async () => [s(String(++calls), 1)], cutoff, { paused: () => calls >= 1 });
		expect(r.outcome.budgetHit).toBe(true);
		expect(r.statuses).toHaveLength(1);
	});
	it('keeps rows already read when a page fails', async () => {
		let n = 0;
		const r = await walkBackTo(async () => {
			if (n++ === 1) throw new Error('boom');
			return [s('1', 1)];
		}, cutoff);
		expect(r.outcome.failed).toBe(true);
		expect(r.statuses).toHaveLength(1);
	});
});
