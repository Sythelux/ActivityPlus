import { beforeEach, describe, expect, it, vi } from 'vitest';

const owner = vi.hoisted(() => ({ server: 'https://a.example', id: '1' }));
vi.mock('$lib/stores/auth', () => ({
	auth: {
		subscribe: (run: (v: unknown) => void) => {
			run({ mastodonServerUri: owner.server, currentUserAccount: { id: owner.id } });
			return () => {};
		}
	}
}));

const data = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (k: string) => data.get(k) ?? null,
	setItem: (k: string, v: string) => void data.set(k, v)
});

import { catchUpWindowKey, rememberedWindow, rememberStep } from './catchUpWindow';

beforeEach(() => {
	data.clear();
	owner.server = 'https://a.example';
	owner.id = '1';
});

describe('catchUpWindow memory', () => {
	it('keys per server and account', () => {
		expect(catchUpWindowKey('https://a.example/', '1')).toBe('activityCatchUpWindow:https://a.example:1');
		expect(catchUpWindowKey(null, null)).toBe('activityCatchUpWindow');
	});
	it('remembers a step per scope and survives a re-read', () => {
		rememberStep('list:7', 'high');
		rememberStep('home', 'low');
		expect(rememberedWindow('list:7', 6)).toBe('12h');
		expect(rememberedWindow('home', 6)).toBe('1h');
		expect(rememberedWindow('local', 6)).toBe('6h');
	});
	it('isolates accounts', () => {
		rememberStep('home', 'high');
		owner.id = '2';
		expect(rememberedWindow('home', 6)).toBe('6h');
	});
});
