import { beforeEach, describe, expect, it, vi } from 'vitest';

const owner = vi.hoisted(() => ({ server: 'https://a.example' }));
vi.mock('$lib/stores/auth', () => ({
	auth: {
		subscribe: (run: (v: unknown) => void) => {
			run({ mastodonServerUri: owner.server });
			return () => {};
		}
	}
}));

const data = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (k: string) => data.get(k) ?? null,
	setItem: (k: string, v: string) => void data.set(k, v),
	removeItem: (k: string) => void data.delete(k)
});

import { readWrappedRevealed, wrappedRevealKey, writeWrappedRevealed } from './wrappedReveal';

beforeEach(() => {
	data.clear();
	owner.server = 'https://a.example';
});

describe('wrapped reveal flag', () => {
	it('keys one flag per server, account and year', () => {
		expect(wrappedRevealKey('https://a.example/', '1', 2026)).toBe('activityWrappedRevealed:https://a.example:1:2026');
		expect(wrappedRevealKey(null, null, 2026)).toBe('activityWrappedRevealed:2026');
	});
	it('starts hidden and stays revealed after a write', () => {
		expect(readWrappedRevealed('1', 2026)).toBe(false);
		writeWrappedRevealed('1', 2026);
		expect(readWrappedRevealed('1', 2026)).toBe(true);
		expect(data.get('activityWrappedRevealed:https://a.example:1:2026')).toBe('1');
	});
	it('is per year, account and server', () => {
		writeWrappedRevealed('1', 2026);
		expect(readWrappedRevealed('1', 2025)).toBe(false);
		expect(readWrappedRevealed('2', 2026)).toBe(false);
		owner.server = 'https://b.example';
		expect(readWrappedRevealed('1', 2026)).toBe(false);
	});
	it('survives blocked storage', () => {
		const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
		expect(() => writeWrappedRevealed('1', 2026, broken)).not.toThrow();
		expect(readWrappedRevealed('1', 2026, broken)).toBe(false);
	});
});
