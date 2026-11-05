/**
 * Store-level spec for the notification read state.
 *
 * The pure rules are covered in `notificationRead.spec.ts`; what this proves is
 * the part the network could still ruin: that a publish re-reads the marker
 * *first*, writes nothing when the server is ahead, and remembers an
 * unsupported server instead of asking again on every open. `$lib/api` is
 * mocked: no request leaves the process.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	getNotificationMarker: vi.fn(),
	saveNotificationMarker: vi.fn()
}));

vi.mock('$lib/api', () => api);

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

/** A signed-in session without touching the network or a real server. */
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
	return { auth, store: await import('./notificationRead') };
}

beforeEach(() => {
	vi.stubGlobal('localStorage', memoryStorage());
	api.getNotificationMarker.mockReset();
	api.saveNotificationMarker.mockReset();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('publishMarkers', () => {
	it('re-reads the marker, then publishes forward', async () => {
		const { store } = await freshStore();
		api.getNotificationMarker.mockResolvedValue({
			lastReadId: '369540',
			version: 2,
			updatedAt: '2026-01-01T00:00:00Z'
		});
		api.saveNotificationMarker.mockResolvedValue(undefined);

		store.recordSeenIds(['369610']);
		await expect(store.publishMarkers()).resolves.toBe(true);

		expect(api.saveNotificationMarker).toHaveBeenCalledWith('369610');
		// The read happens first: that order is the whole no-backwards defence.
		expect(api.getNotificationMarker.mock.invocationCallOrder[0]).toBeLessThan(
			api.saveNotificationMarker.mock.invocationCallOrder[0]
		);
	});

	it('writes nothing when another client is already ahead (stale tab)', async () => {
		const { store } = await freshStore();
		api.getNotificationMarker.mockResolvedValue({
			lastReadId: '369700',
			version: 9,
			updatedAt: '2026-01-01T00:00:00Z'
		});

		store.recordSeenIds(['369610']);
		await expect(store.publishMarkers()).resolves.toBe(false);

		expect(api.saveNotificationMarker).not.toHaveBeenCalled();
		// ... but the local watermark catches up with the server's.
		expect(store.currentWatermark()).toBe('369700');
	});

	it('writes nothing when the marker is level', async () => {
		const { store } = await freshStore();
		api.getNotificationMarker.mockResolvedValue({
			lastReadId: '369610',
			version: 3,
			updatedAt: '2026-01-01T00:00:00Z'
		});

		store.recordSeenIds(['369610']);
		await expect(store.publishMarkers()).resolves.toBe(false);
		expect(api.saveNotificationMarker).not.toHaveBeenCalled();
	});

	it('does nothing at all before anything has been seen', async () => {
		const { store } = await freshStore();
		await expect(store.publishMarkers()).resolves.toBe(false);
		expect(api.getNotificationMarker).not.toHaveBeenCalled();
		expect(api.saveNotificationMarker).not.toHaveBeenCalled();
	});

	it('records an unsupported server instead of retrying on every open', async () => {
		const { store } = await freshStore();
		api.getNotificationMarker.mockRejectedValue({ response: { status: 404 } });

		store.recordSeenIds(['42']);
		await expect(store.publishMarkers()).resolves.toBe(false);
		expect(api.getNotificationMarker).toHaveBeenCalledTimes(1);

		// Second and third attempts inside the negative-cache window cost no request.
		await store.publishMarkers();
		await store.refreshMarker();
		expect(api.getNotificationMarker).toHaveBeenCalledTimes(1);
		expect(api.saveNotificationMarker).not.toHaveBeenCalled();
		// The watermark is still local, so the badge keeps working.
		expect(store.currentWatermark()).toBe('42');
	});

	it('does not treat a throttled marker read as "unsupported"', async () => {
		const { store } = await freshStore();
		api.getNotificationMarker.mockRejectedValue({ response: { status: 429 } });

		store.recordSeenIds(['42']);
		await expect(store.publishMarkers()).resolves.toBe(false);
		expect(api.saveNotificationMarker).not.toHaveBeenCalled();

		// A 429 must not poison the capability: the next attempt asks again.
		api.getNotificationMarker.mockResolvedValue(undefined);
		await store.publishMarkers();
		expect(api.getNotificationMarker).toHaveBeenCalledTimes(2);
	});
});

describe('refreshMarker', () => {
	it('merges a server marker that is ahead of the local one', async () => {
		const { store } = await freshStore();
		store.setReadState({ lastReadId: '100', maxSeenId: '100', markerVersion: 1, updatedAt: 0 });
		api.getNotificationMarker.mockResolvedValue({
			lastReadId: '200',
			version: 4,
			updatedAt: '2026-01-01T00:00:00Z'
		});

		await store.refreshMarker();

		expect(store.currentWatermark()).toBe('200');
		expect(store.unreadCount([{ id: '150' }, { id: '201' }])).toBe(1);
	});

	it('keeps the local watermark when the server has none', async () => {
		const { store } = await freshStore();
		store.setReadState({ lastReadId: '150', maxSeenId: '150', markerVersion: 1, updatedAt: 0 });
		api.getNotificationMarker.mockResolvedValue(undefined);

		await store.refreshMarker();

		expect(store.currentWatermark()).toBe('150');
	});
});

describe('resetAfterClear', () => {
	it('drops the local watermark and re-reads the marker', async () => {
		const { store } = await freshStore();
		store.setReadState({ lastReadId: '369610', maxSeenId: '369610', markerVersion: 3, updatedAt: 1 });
		api.getNotificationMarker.mockResolvedValue({
			lastReadId: '369600',
			version: 5,
			updatedAt: '2026-01-01T00:00:00Z'
		});

		await store.resetAfterClear();

		expect(store.currentWatermark()).toBe('369600');
		expect(api.getNotificationMarker).toHaveBeenCalledTimes(1);
	});
});

describe('recordSeenIds', () => {
	it('only ever raises the newest seen id', async () => {
		const { store } = await freshStore();
		store.recordSeenIds(['50', '100']);
		store.recordSeenIds(['40']);
		let seen: string | null = null;
		const off = store.notificationRead.subscribe((state) => (seen = state.maxSeenId));
		off();
		expect(seen).toBe('100');
	});
});
