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

import {
	acrossDismissed,
	acrossDismissedKey,
	dismissAcross,
	readAcrossDismissed,
	restoreAcross,
	writeAcrossDismissed
} from './catchUpTiles';

function switchTo(server: string, id: string) {
	owner.server = server;
	owner.id = id;
	owner.subs.forEach((run) => run({ mastodonServerUri: server, currentUserAccount: { id } }));
}

beforeEach(() => {
	data.clear();
	switchTo('https://a.example', '1');
});

describe('across-all-lists dismissal', () => {
	it('keys per server and account, unscoped while signed out', () => {
		expect(acrossDismissedKey('https://a.example/', '1')).toBe('activityCatchUpAcrossDismissed:https://a.example:1');
		expect(acrossDismissedKey(null, null)).toBe('activityCatchUpAcrossDismissed');
	});
	it('starts shown, and dismiss sets the flag in storage', () => {
		expect(get(acrossDismissed)).toBe(false);
		dismissAcross();
		expect(get(acrossDismissed)).toBe(true);
		expect(data.get('activityCatchUpAcrossDismissed:https://a.example:1')).toBe('1');
	});
	it('reads back after a reload (a fresh read of the key)', () => {
		dismissAcross();
		expect(readAcrossDismissed(acrossDismissedKey('https://a.example', '1'))).toBe(true);
	});
	it('is per account: another account is unaffected and keeps its own', () => {
		dismissAcross();
		switchTo('https://a.example', '2');
		expect(get(acrossDismissed)).toBe(false);
		dismissAcross();
		restoreAcross();
		switchTo('https://a.example', '1');
		expect(get(acrossDismissed)).toBe(true);
	});
	it('restore removes the flag', () => {
		dismissAcross();
		restoreAcross();
		expect(get(acrossDismissed)).toBe(false);
		expect(data.size).toBe(0);
	});
	it('survives blocked storage without throwing', () => {
		const broken = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			},
			removeItem: () => {
				throw new Error('blocked');
			}
		};
		expect(readAcrossDismissed('k', broken)).toBe(false);
		expect(() => writeAcrossDismissed('k', true, broken)).not.toThrow();
	});
});
