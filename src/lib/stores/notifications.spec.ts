/**
 * Store-level spec for the shared notifications list.
 *
 * No DOM: the store is plain `svelte/store` + `$lib/api`, so the behaviours the
 * components only *use* can be asserted directly, the boot load, the TTL, the
 * stream ingestion, and the one that matters most after a clear-all: a fetch
 * that was already in flight when the user cleared can never paint the deleted
 * rows back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

const api = vi.hoisted(() => ({ getNotifications: vi.fn(), clearAllNotificationsOnServer: vi.fn() }));
const read = vi.hoisted(() => ({
	recordSeenIds: vi.fn(),
	refreshMarker: vi.fn(),
	resetAfterClear: vi.fn(),
	markAllReadLocally: vi.fn()
}));

vi.mock('$lib/api', () => api);
vi.mock('$lib/stores/notificationRead', () => read);

function memoryStorage(): Storage {
	const map = new Map<string, string>();
	return {
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => void map.set(key, value),
		removeItem: (key: string) => void map.delete(key),
		clear: () => map.clear(),
		key: (index: number) => Array.from(map.keys())[index] ?? null,
		get length() {
			return map.size;
		}
	} as Storage;
}

function note(id: string): { id: string; type: string } {
	return { id, type: 'mention' };
}

async function freshStore() {
	vi.resetModules();
	const { auth } = await import('$lib/stores/auth');
	auth.setState({
		clientId: 'client',
		clientSecret: 'secret',
		accessToken: 'token',
		tokenScope: 'read write',
		code: 'code',
		mastodonServerUri: 'http://mock.test',
		currentUserAccount: { id: '1000', username: 'syd' } as never
	});
	return await import('./notifications');
}

beforeEach(() => {
	vi.stubGlobal('localStorage', memoryStorage());
	api.getNotifications.mockReset();
	api.clearAllNotificationsOnServer.mockReset();
	read.recordSeenIds.mockReset();
	read.resetAfterClear.mockReset();
	read.markAllReadLocally.mockReset();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('loadNotifications', () => {
	it('paints the fetched list and reports the ids as seen', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('2'), note('1')]);

		await store.loadNotifications();

		expect(get(store.notifications).items.map((n) => n.id)).toEqual(['2', '1']);
		expect(get(store.notifications).loading).toBe(false);
		expect(read.recordSeenIds).toHaveBeenCalledWith(['2', '1']);
	});

	it('serves a warm cache instead of fetching again', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1')]);
		await store.loadNotifications();
		await store.loadNotifications();
		expect(api.getNotifications).toHaveBeenCalledTimes(1);
	});

	it('forces a refetch when asked', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1')]);
		await store.loadNotifications();
		await store.loadNotifications(true);
		expect(api.getNotifications).toHaveBeenCalledTimes(2);
	});

	it('shares one request between surfaces asking at the same moment', async () => {
		const store = await freshStore();
		let resolve: (value: unknown) => void = () => {};
		api.getNotifications.mockImplementation(
			() => new Promise((r) => (resolve = r as (value: unknown) => void))
		);

		const first = store.loadNotifications();
		const second = store.loadNotifications();
		resolve([note('1')]);
		await Promise.all([first, second]);

		expect(api.getNotifications).toHaveBeenCalledTimes(1);
	});

	it('records the failure in state instead of rejecting', async () => {
		const store = await freshStore();
		api.getNotifications.mockRejectedValue(new Error('nope'));

		await expect(store.loadNotifications()).resolves.toEqual([]);
		expect(get(store.notifications).error).toBe('nope');
		expect(get(store.notifications).loading).toBe(false);
	});
});

describe('ingestNotification', () => {
	it('prepends a streamed notification and dedupes by id', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1')]);
		await store.loadNotifications();

		store.ingestNotification(note('2') as never);
		store.ingestNotification(note('2') as never);

		expect(get(store.notifications).items.map((n) => n.id)).toEqual(['2', '1']);
		expect(read.recordSeenIds).toHaveBeenLastCalledWith(['2']);
	});
});

describe('clearNotificationsLocal: nothing repaints what was deleted', () => {
	it('empties the list and the cache', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1'), note('2')]);
		await store.loadNotifications();
		const key = store.notificationsCacheKey();
		expect(key).not.toBeNull();
		expect(localStorage.getItem(key as string)).not.toBeNull();

		store.clearNotificationsLocal();

		expect(get(store.notifications).items).toEqual([]);
		expect(localStorage.getItem(key as string)).toBeNull();
	});

	it('drops a fetch that was already in flight when the clear landed', async () => {
		const store = await freshStore();
		let resolve: (value: unknown) => void = () => {};
		api.getNotifications.mockImplementation(
			() => new Promise((r) => (resolve = r as (value: unknown) => void))
		);

		// The 60 s poll fires, and the user clears before it comes back.
		const poll = store.loadNotifications(true);
		store.clearNotificationsLocal();
		resolve([note('1'), note('2')]);
		await poll;

		expect(get(store.notifications).items).toEqual([]);
		expect(get(store.notifications).error).toBeNull();
	});

	it('lets the next load through after the clear', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValueOnce([note('1')]);
		await store.loadNotifications();
		store.clearNotificationsLocal();

		api.getNotifications.mockResolvedValueOnce([note('3')]);
		await store.loadNotifications();
		expect(get(store.notifications).items.map((n) => n.id)).toEqual(['3']);
	});
});

describe('clearAllNotifications', () => {
	it('clears the list and resets the read state, without refetching', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1'), note('2')]);
		await store.loadNotifications();
		api.getNotifications.mockClear();

		await store.clearAllNotifications('clear');

		expect(api.clearAllNotificationsOnServer).toHaveBeenCalledTimes(1);
		expect(get(store.notifications).items).toEqual([]);
		expect(read.resetAfterClear).toHaveBeenCalledTimes(1);
		expect(read.markAllReadLocally).not.toHaveBeenCalled();
		expect(api.getNotifications).not.toHaveBeenCalled();
	});

	it('leaves the list untouched when the server refuses', async () => {
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1'), note('2')]);
		await store.loadNotifications();
		api.clearAllNotificationsOnServer.mockRejectedValue(new Error('403'));

		await expect(store.clearAllNotifications('clear')).rejects.toThrow('403');
		expect(get(store.notifications).items.map((n) => n.id)).toEqual(['1', '2']);
		expect(read.resetAfterClear).not.toHaveBeenCalled();
	});

	it('keeps the rows for the mark-all-read variant', async () => {
		// Firefish: the endpoint deletes nothing, so nothing may disappear.
		const store = await freshStore();
		api.getNotifications.mockResolvedValue([note('1')]);
		await store.loadNotifications();

		await store.clearAllNotifications('mark-read');

		expect(get(store.notifications).items.map((n) => n.id)).toEqual(['1']);
		expect(read.markAllReadLocally).toHaveBeenCalledTimes(1);
		expect(read.resetAfterClear).not.toHaveBeenCalled();
	});
});
