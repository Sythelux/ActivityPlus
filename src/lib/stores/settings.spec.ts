// The settings store reads localStorage once, at module import, so every case
// here seeds storage, resets the module registry and imports the store fresh,
// the same thing a page reload does.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';

const DESKTOP_NOTIFICATIONS_KEY = 'activityNotificationsEnabled';

class MemoryStorage {
	private data = new Map<string, string>();

	constructor(seed: Record<string, string> = {}) {
		for (const [key, value] of Object.entries(seed)) this.data.set(key, value);
	}

	get length(): number {
		return this.data.size;
	}

	key(index: number): string | null {
		return [...this.data.keys()][index] ?? null;
	}

	getItem(key: string): string | null {
		return this.data.has(key) ? (this.data.get(key) as string) : null;
	}

	setItem(key: string, value: string): void {
		this.data.set(key, String(value));
	}

	removeItem(key: string): void {
		this.data.delete(key);
	}

	clear(): void {
		this.data.clear();
	}
}

async function loadSettings(storage: MemoryStorage) {
	vi.resetModules();
	vi.stubGlobal('localStorage', storage);
	const module = await import('./settings');
	return module.settings;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

describe('desktop notifications master switch', () => {
	it('persists "on" in the format the store reads back', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.setDesktopNotifications(true);
		expect(storage.getItem(DESKTOP_NOTIFICATIONS_KEY)).toBe('true');
	});

	it('persists "off" in the format the store reads back', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.setDesktopNotifications(true);
		settings.setDesktopNotifications(false);
		expect(storage.getItem(DESKTOP_NOTIFICATIONS_KEY)).toBe('false');
	});

	it('stays on across a reload', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.setDesktopNotifications(true);

		const reloaded = await loadSettings(storage);
		expect(get(reloaded).desktopNotifications).toBe(true);
	});

	it('stays off across a reload', async () => {
		const storage = new MemoryStorage({ [DESKTOP_NOTIFICATIONS_KEY]: 'true' });
		const settings = await loadSettings(storage);
		settings.setDesktopNotifications(false);

		const reloaded = await loadSettings(storage);
		expect(get(reloaded).desktopNotifications).toBe(false);
	});

	it('reads a legacy "1" as on, so existing users keep the feature', async () => {
		const settings = await loadSettings(
			new MemoryStorage({ [DESKTOP_NOTIFICATIONS_KEY]: '1' })
		);
		expect(get(settings).desktopNotifications).toBe(true);
	});

	it('reads a legacy "" as off', async () => {
		const settings = await loadSettings(
			new MemoryStorage({ [DESKTOP_NOTIFICATIONS_KEY]: '' })
		);
		expect(get(settings).desktopNotifications).toBe(false);
	});

	it('falls back when the stored value is neither', async () => {
		const settings = await loadSettings(
			new MemoryStorage({ [DESKTOP_NOTIFICATIONS_KEY]: 'maybe' })
		);
		expect(get(settings).desktopNotifications).toBe(false);
	});

	it('still defaults to off when nothing is stored', async () => {
		const settings = await loadSettings(new MemoryStorage());
		expect(get(settings).desktopNotifications).toBe(false);
	});
});

describe('muted posts are an observation log, not the account mute list', () => {
	// The mute action is a server call, and the settings view can
	// only list what this browser muted. The store records exactly that.
	const MUTED_STATUSES_KEY = 'statusMuteList';

	it('records a post muted from this browser', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.muteStatus('110');
		expect(get(settings).mutedStatusIds).toEqual(['110']);
	});

	it('keeps the record across a reload', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.muteStatus('110');

		const reloaded = await loadSettings(storage);
		expect(get(reloaded).mutedStatusIds).toEqual(['110']);
		expect(storage.getItem(MUTED_STATUSES_KEY)).toBe('["110"]');
	});

	it('records a post once, however often it is muted', async () => {
		const settings = await loadSettings(new MemoryStorage());
		settings.muteStatus('110');
		settings.muteStatus('110');
		expect(get(settings).mutedStatusIds).toEqual(['110']);
	});

	it('drops the record on unmute', async () => {
		const settings = await loadSettings(new MemoryStorage({ [MUTED_STATUSES_KEY]: '["110","111"]' }));
		settings.unmuteStatus('110');
		expect(get(settings).mutedStatusIds).toEqual(['111']);
	});

	it('still reads entries an older build wrote', async () => {
		const settings = await loadSettings(new MemoryStorage({ [MUTED_STATUSES_KEY]: '["42"]' }));
		expect(get(settings).mutedStatusIds).toEqual(['42']);
	});

	it('has no entries when nothing was ever muted', async () => {
		const settings = await loadSettings(new MemoryStorage());
		expect(get(settings).mutedStatusIds).toEqual([]);
	});
});

describe('other boolean settings survive a reload', () => {
	it('on values stay on', async () => {
		const storage = new MemoryStorage();
		const settings = await loadSettings(storage);
		settings.setReduceMotion(true);
		settings.setMultiLineMode(true);

		const reloaded = await loadSettings(storage);
		expect(get(reloaded).reduceMotion).toBe(true);
		expect(get(reloaded).multiLineMode).toBe(true);
	});

	it('off values stay off', async () => {
		const storage = new MemoryStorage({ activityReduceMotion: 'true', multiLineMode: 'true' });
		const settings = await loadSettings(storage);
		settings.setReduceMotion(false);
		settings.setMultiLineMode(false);

		const reloaded = await loadSettings(storage);
		expect(get(reloaded).reduceMotion).toBe(false);
		expect(get(reloaded).multiLineMode).toBe(false);
	});
});

describe('catch-up middle step', () => {
	const KEY = 'activityCatchUpMiddleHours';

	async function load(storage: MemoryStorage) {
		vi.resetModules();
		vi.stubGlobal('localStorage', storage);
		return import('./settings');
	}

	it('clamps to whole hours 1-12', async () => {
		const { clampCatchUpMiddleHours: clamp } = await load(new MemoryStorage());
		expect(clamp(1)).toBe(1);
		expect(clamp(12)).toBe(12);
		expect(clamp(6)).toBe(6);
		expect(clamp(0)).toBe(1);
		expect(clamp(13)).toBe(12);
		expect(clamp(-4)).toBe(1);
		expect(clamp(7.4)).toBe(7);
		expect(clamp(7.6)).toBe(8);
		expect(clamp('9')).toBe(9);
	});

	it('falls back to the default for nonsense', async () => {
		const { clampCatchUpMiddleHours: clamp } = await load(new MemoryStorage());
		for (const junk of [NaN, Infinity, 'abc', '', null, undefined, {}, []]) {
			expect(clamp(junk)).toBe(6);
		}
	});

	it('defaults to 6 with nothing stored', async () => {
		const { settings } = await load(new MemoryStorage());
		expect(get(settings).catchUpMiddleHours).toBe(6);
	});

	it('never stores an out-of-range value and notifies subscribers', async () => {
		const storage = new MemoryStorage();
		const { settings } = await load(storage);
		const seen: number[] = [];
		const stop = settings.subscribe((s) => seen.push(s.catchUpMiddleHours));
		settings.setCatchUpMiddleHours(99);
		settings.setCatchUpMiddleHours(NaN);
		stop();
		expect(seen).toEqual([6, 12, 6]);
		expect(storage.getItem(KEY)).toBe('6');
	});

	it('persists across a reload and repairs a corrupt stored value', async () => {
		const storage = new MemoryStorage();
		const first = await load(storage);
		first.settings.setCatchUpMiddleHours(9);
		expect(get((await load(storage)).settings).catchUpMiddleHours).toBe(9);

		storage.setItem(KEY, '400');
		expect(get((await load(storage)).settings).catchUpMiddleHours).toBe(12);
		storage.setItem(KEY, 'garbage');
		expect(get((await load(storage)).settings).catchUpMiddleHours).toBe(6);
	});

	it('is stored per server and account and follows an account switch', async () => {
		const storage = new MemoryStorage({
			mastodonServerUri: 'https://a.example',
			currentUserAccount: JSON.stringify({ id: '1' })
		});
		const { settings } = await load(storage);
		const { auth } = await import('./auth');
		settings.setCatchUpMiddleHours(3);
		expect(storage.getItem(`${KEY}:https://a.example:1`)).toBe('3');
		expect(storage.getItem(KEY)).toBeNull();

		auth.setCurrentUserAccount({ id: '2' } as never);
		expect(get(settings).catchUpMiddleHours).toBe(6);
		settings.setCatchUpMiddleHours(10);

		auth.setCurrentUserAccount({ id: '1' } as never);
		expect(get(settings).catchUpMiddleHours).toBe(3);
	});
});
