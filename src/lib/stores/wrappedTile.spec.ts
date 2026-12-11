import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

const owner = vi.hoisted(() => ({ server: 'https://a.example', id: '1', subs: [] as Array<(v: unknown) => void> }));
vi.mock('$lib/stores/auth', () => ({
	auth: {
		subscribe: (run: (v: unknown) => void) => {
			owner.subs.push(run);
			run({ mastodonServerUri: owner.server, currentUserAccount: { id: owner.id } });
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

import { dismissWrapped, followSeason, restoreWrapped, wrappedDismissed, wrappedDismissedKey } from './wrappedTile';

function switchTo(server: string, id: string) {
	owner.server = server;
	owner.id = id;
	owner.subs.forEach((run) => run({ mastodonServerUri: server, currentUserAccount: { id } }));
}

beforeEach(() => {
	data.clear();
	switchTo('https://a.example', '1');
	followSeason(2026);
});

describe('wrapped tile dismissal', () => {
	it('keys one flag per server, account and year', () => {
		expect(wrappedDismissedKey('https://a.example/', '1', 2026)).toBe('activityWrappedTileDismissed:https://a.example:1:2026');
	});
	it('is per season: dismissing 2026 leaves 2027 showing', () => {
		dismissWrapped();
		expect(get(wrappedDismissed)).toBe(true);
		followSeason(2027);
		expect(get(wrappedDismissed)).toBe(false);
		followSeason(2026);
		expect(get(wrappedDismissed)).toBe(true);
	});
	it('is per account and per server', () => {
		dismissWrapped();
		switchTo('https://a.example', '2');
		expect(get(wrappedDismissed)).toBe(false);
		switchTo('https://b.example', '1');
		expect(get(wrappedDismissed)).toBe(false);
		switchTo('https://a.example', '1');
		expect(get(wrappedDismissed)).toBe(true);
	});
	it('survives a reload (the flag is in storage)', () => {
		dismissWrapped();
		expect(data.get('activityWrappedTileDismissed:https://a.example:1:2026')).toBe('1');
		followSeason(2026);
		expect(get(wrappedDismissed)).toBe(true);
	});
	it('restore brings it back', () => {
		dismissWrapped();
		restoreWrapped();
		expect(get(wrappedDismissed)).toBe(false);
		expect(data.size).toBe(0);
	});
	it('does nothing out of season', () => {
		followSeason(null);
		dismissWrapped();
		expect(get(wrappedDismissed)).toBe(false);
		expect(data.size).toBe(0);
	});
});
