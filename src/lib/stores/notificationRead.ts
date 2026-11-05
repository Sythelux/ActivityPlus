import { writable, get } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import { getNotificationMarker, saveNotificationMarker } from '$lib/api';
import {
	isUnsupportedMarkersError,
	markersUnsupportedRecently,
	maxId,
	newestId,
	planMarkerPublish,
	unreadCountOf,
	type NotificationMarker
} from '$lib/notificationRead';

/**
 * The signed-in account's notification read state.
 *
 * One store, one watermark, three consumers: the bell's badge, the panel and
 * `/notifications`. The rules themselves are pure and live in
 * `$lib/notificationRead`; this module owns only the two things a pure
 * function cannot do, the network, and remembering across reloads.
 *
 * What is persisted (per server + account, exactly like `stores/lists.ts`):
 *
 * - `lastReadId`: the watermark this browser believes is read. Painted
 *   immediately on boot, so the badge is right before any request lands.
 * - `maxSeenId`: the newest notification id this browser has actually
 *   *shown*. The publish rule needs it: "read" means "the newest thing I was
 *   shown", never "the newest thing that exists".
 * - `markerVersion` / `updatedAt`: what the server said, kept for diagnostics
 *   and for spotting a server that stopped accepting writes.
 * - `markersUnsupportedAt`: negative cache for a family without the endpoint
 *   (same pattern as `api/detect.ts`): local-only for a day, then retried.
 *
 * Both `refreshMarker` and `publishMarkers` re-read before they decide
 * anything. Mastodon does not clamp a marker write, so the only safe floor is
 * a value fetched in the same breath as the one we are about to send.
 */
export interface NotificationReadState {
	lastReadId: string | null;
	maxSeenId: string | null;
	markerVersion: number;
	updatedAt: number;
	markersUnsupportedAt?: number;
}

const KEY_PREFIX = 'activityplus.notificationRead.v1:';

const EMPTY: NotificationReadState = {
	lastReadId: null,
	maxSeenId: null,
	markerVersion: 0,
	updatedAt: 0
};

const store = writable<NotificationReadState>({ ...EMPTY });

export const notificationRead = { subscribe: store.subscribe };

/** One publish at a time: concurrent callers share it (see `publishMarkers`). */
let publishInflight: Promise<boolean> | null = null;

/** Key for the current server + account, or `null` while signed out. */
function ownerKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${KEY_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

function persist(state: NotificationReadState): void {
	if (typeof localStorage === 'undefined') return;
	const key = ownerKey();
	if (!key) return;
	try {
		localStorage.setItem(key, JSON.stringify(state));
	} catch {
		// quota: the in-memory value still carries this session
	}
}

function readPersisted(key: string): NotificationReadState | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<NotificationReadState>;
		return {
			lastReadId: typeof parsed.lastReadId === 'string' ? parsed.lastReadId : null,
			maxSeenId: typeof parsed.maxSeenId === 'string' ? parsed.maxSeenId : null,
			markerVersion: typeof parsed.markerVersion === 'number' ? parsed.markerVersion : 0,
			updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
			...(typeof parsed.markersUnsupportedAt === 'number'
				? { markersUnsupportedAt: parsed.markersUnsupportedAt }
				: {})
		};
	} catch {
		return null;
	}
}

/** Write a new state and mirror it to localStorage. */
export function setReadState(next: NotificationReadState): void {
	store.set(next);
	persist(next);
}

// Self-reset on logout / server / account switch: one account's watermark must
// never decide another's badge (same shape as `stores/connections.ts`).
let lastSeenOwner: string | null = null;
try {
	auth.subscribe(() => {
		const owner = ownerKey();
		if (owner === lastSeenOwner) return;
		lastSeenOwner = owner;
		if (!owner) {
			store.set({ ...EMPTY });
			return;
		}
		store.set(readPersisted(owner) ?? { ...EMPTY });
	});
} catch {
	// store unavailable (SSR / test): skip
}

function patch(update: (current: NotificationReadState) => NotificationReadState): NotificationReadState {
	const current = get(store);
	const next = update(current);
	setReadState(next);
	return next;
}

/**
 * Note the ids the user has been shown. Called by the notifications store on
 * every load and every streamed notification; it only ever raises `maxSeenId`,
 * so a list that arrives shorter (a filter, a pagination) cannot lower it.
 *
 * This is *seen*, not *read*: nothing is published from here. Publishing
 * happens at the moments the surface is actually looked at (panel open/close,
 * `/notifications` mount, tab hidden), which is what keeps a background boot
 * fetch from silently marking the whole account read.
 */
export function recordSeenIds(ids: ReadonlyArray<string>): void {
	const newest = newestId(ids);
	if (!newest) return;
	const current = get(store);
	if (current.maxSeenId && maxId(current.maxSeenId, newest) === current.maxSeenId) return;
	patch((state) => ({ ...state, maxSeenId: newest, updatedAt: Date.now() }));
}

/** Merge a freshly read server marker into the local state. */
function absorbMarker(marker: NotificationMarker | undefined, maxSeenId: string | null): void {
	if (!marker) return;
	patch((state) => {
		const merged = planMarkerPublish({
			serverId: marker.lastReadId,
			localId: state.lastReadId,
			maxSeenId
		});
		return {
			...state,
			lastReadId: merged.lastReadId,
			markerVersion: marker.version,
			updatedAt: Date.now()
		};
	});
}

/**
 * Read the server marker and merge it in (a `GET` only, safe at boot, safe on
 * every mount). Resolves to the marker, or `undefined` when the account has
 * none / the server has no endpoint.
 */
export async function refreshMarker(): Promise<NotificationMarker | undefined> {
	if (!ownerKey()) return undefined;
	if (markersUnsupportedRecently(get(store).markersUnsupportedAt)) return undefined;
	const maxSeenId = get(store).maxSeenId;
	try {
		const marker = await getNotificationMarker();
		absorbMarker(marker, maxSeenId);
		return marker;
	} catch (error) {
		if (isUnsupportedMarkersError(error)) {
			patch((state) => ({ ...state, markersUnsupportedAt: Date.now() }));
			return undefined;
		}
		// Transient (429 / network): leave the local watermark standing.
		return undefined;
	}
}

/**
 * Publish the read watermark, if and only if it moves the server forward.
 *
 * Re-reads the marker first: this is the whole defence against a stale tab
 * regressing the account. When the server has no marker, or has one behind
 * what the user has seen, the write goes out; when it is level or ahead,
 * nothing is sent at all.
 */
export async function publishMarkers(): Promise<boolean> {
	// Two surfaces can publish in the same tick (the panel closing while
	// `/notifications` mounts). Sharing one attempt means one re-read and one
	// write instead of two racing each other into the same marker.
	if (publishInflight) return publishInflight;
	const attempt = doPublish().finally(() => {
		if (publishInflight === attempt) publishInflight = null;
	});
	publishInflight = attempt;
	return attempt;
}

async function doPublish(): Promise<boolean> {
	if (!ownerKey()) return false;
	const state = get(store);
	if (!state.maxSeenId) return false;

	/**
	 * Local-only advance: "read here" is true even on a server that has no
	 * marker, so the local watermark takes what the user has seen. This is the
	 * whole fallback, an unsupported family keeps a working badge, and the
	 * badge still drops to 0 when the panel is opened.
	 */
	const adoptLocal = (): void => {
		const merged = maxId(get(store).lastReadId, state.maxSeenId);
		if (merged !== get(store).lastReadId) {
			patch((current) => ({ ...current, lastReadId: merged, updatedAt: Date.now() }));
		}
	};

	if (markersUnsupportedRecently(state.markersUnsupportedAt)) {
		adoptLocal();
		return false;
	}

	let serverId: string | null = null;
	try {
		const fresh = await getNotificationMarker();
		serverId = fresh?.lastReadId ?? null;
		if (fresh) absorbMarker(fresh, state.maxSeenId);
	} catch (error) {
		if (isUnsupportedMarkersError(error)) {
			patch((current) => ({ ...current, markersUnsupportedAt: Date.now() }));
		}
		// No fresh read, no publish: writing blind is the regression we refuse.
		adoptLocal();
		return false;
	}

	const plan = planMarkerPublish({
		serverId,
		localId: get(store).lastReadId,
		maxSeenId: state.maxSeenId
	});
	if (plan.lastReadId !== get(store).lastReadId) {
		patch((current) => ({ ...current, lastReadId: plan.lastReadId, updatedAt: Date.now() }));
	}
	if (!plan.publish) return false;

	try {
		const written = await saveNotificationMarker(plan.publish);
		// A server that answers with the marker echoes what it stored; trust it
		// over our own arithmetic when it disagrees.
		absorbMarker(written, state.maxSeenId);
		patch((current) => ({ ...current, lastReadId: maxId(plan.lastReadId, plan.publish) }));
		return true;
	} catch (error) {
		if (isUnsupportedMarkersError(error)) {
			patch((current) => ({ ...current, markersUnsupportedAt: Date.now() }));
			return false;
		}
		throw error;
	}
}

/**
 * After a clear-all: there is nothing left to be unread here, so the local
 * watermark is dropped (a watermark over an empty list means nothing) and the
 * server's marker is re-read, which is what another client will see too.
 */
export async function resetAfterClear(): Promise<void> {
	setReadState({ ...EMPTY, updatedAt: Date.now() });
	await refreshMarker();
}

/**
 * "Mark all read" where the server has no such marker write that means it
 * (Firefish: the dismiss endpoint marks read server-side, and its own marker
 * may not move). Locally, everything the user has been shown counts as read, so
 * the badge drops to 0 while the rows stay on screen for reference.
 */
export function markAllReadLocally(): void {
	const state = get(store);
	const reached = maxId(state.lastReadId, state.maxSeenId);
	if (!reached || reached === state.lastReadId) return;
	patch((current) => ({ ...current, lastReadId: reached, updatedAt: Date.now() }));
}


/** The watermark the UI should count against: `max(server, local)`, already merged. */
export function currentWatermark(): string | null {
	return get(store).lastReadId;
}

/** Unread count for a list, against the current watermark. */
export function unreadCount(items: ReadonlyArray<{ id: string }>): number {
	return unreadCountOf(items, get(store).lastReadId);
}

/**
 * Publish when the tab goes away. A close cannot wait for a request, but a
 * hidden tab can: `visibilitychange` fires before the page is frozen, which is
 * the last moment we have.
 *
 * Installed once from the root layout; returns a disposer only so tests and
 * HMR can take it back.
 */
let triggersInstalled = false;
export function installReadPublishTriggers(): () => void {
	if (typeof document === 'undefined' || triggersInstalled) return () => {};
	triggersInstalled = true;
	const onVisibility = (): void => {
		if (document.visibilityState === 'hidden') void publishMarkers().catch(() => {});
	};
	document.addEventListener('visibilitychange', onVisibility);
	return () => {
		document.removeEventListener('visibilitychange', onVisibility);
		triggersInstalled = false;
	};
}
