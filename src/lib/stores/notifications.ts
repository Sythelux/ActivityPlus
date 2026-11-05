import { writable, get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { clearAllNotificationsOnServer, getNotifications } from '$lib/api';
import { markAllReadLocally, recordSeenIds, refreshMarker, resetAfterClear } from '$lib/stores/notificationRead';

/**
 * The signed-in account's notifications, in one place.
 *
 * Three surfaces used to hold three answers: the bell fetched on open and kept
 * a private array, `/notifications` fetched again on mount and kept another,
 * and the "Desktop notifications" poll fetched a third time with results that
 * were never shown anywhere. Comparing them (`badge = list.length`) measured
 * "how many I happened to load", not "how many are unread", 0 before the bell
 * was ever clicked, 20 after, forever.
 *
 * One store now, read by all three:
 *
 * - `load(force?)`: stale-while-revalidate, keyed per server + account, with
 *   the same 5-minute TTL and localStorage cache as `stores/lists.ts`. The
 *   cache is painted instantly, so opening the panel never starts at "empty,
 *   loading".
 * - `ingest(n)`: a streamed notification goes to the same list, so the badge
 *   moves while the panel is closed.
 * - `clearLocal()`: a clear-all empties the list, and a fetch that was already
 *   in flight when it happened can never paint the deleted rows back
 *   (`generation`).
 *
 * The unread *count* is not here: it is the watermark's business
 * (`stores/notificationRead`), because a list length cannot answer it.
 */
export interface NotificationsState {
	items: Entity.Notification[];
	loading: boolean;
	error: string | null;
}

/** Same page the bell has always asked for (40, of which the panel shows 20). */
export const NOTIFICATIONS_LIMIT = 40;

const CACHE_TTL_MS = 5 * 60_000;
const CACHE_PREFIX = 'activityplus.notifications.v1:';

const store = writable<NotificationsState>({ items: [], loading: false, error: null });

export const notifications = { subscribe: store.subscribe };

let inflight: Promise<Entity.Notification[]> | null = null;
let lastFetched: { key: string; at: number } | null = null;
let lastHydrated: string | null = null;
/**
 * Set once per session by `scheduleIdleNotificationsWarmup`: the marker has no
 * TTL of its own, so a layout effect that re-runs (the account arriving, a
 * route change) must not queue a second idle marker read on top of the first.
 */
let warmupScheduled = false;
/**
 * Bumped by `clearLocal()`. A fetch that started before a clear resolves into a
 * world where the rows no longer exist, so its result is dropped rather than
 * painted: the 60 s poll must not resurrect what the user just deleted.
 */
let generation = 0;

/** Key for the current server + account, or `null` while signed out. */
export function notificationsCacheKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${CACHE_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

interface StoredNotifications {
	at: number;
	items: Entity.Notification[];
}

function readCache(key: string): StoredNotifications | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as StoredNotifications;
		if (!Array.isArray(parsed.items) || typeof parsed.at !== 'number') return null;
		if (Date.now() - parsed.at > CACHE_TTL_MS) return null;
		return parsed;
	} catch {
		return null;
	}
}

function writeCache(key: string, items: Entity.Notification[]): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(key, JSON.stringify({ at: Date.now(), items } satisfies StoredNotifications));
	} catch {
		// quota: the in-memory list still carries this session
	}
}

// Self-reset on logout / server / account switch: never show one account's
// notifications to another (same shape as `stores/lists.ts`).
let lastSeenOwner: string | null = null;
try {
	auth.subscribe(() => {
		const owner = notificationsCacheKey();
		if (owner === lastSeenOwner) return;
		lastSeenOwner = owner;
		lastHydrated = null;
		lastFetched = null;
		inflight = null;
		warmupScheduled = false;
		generation += 1;
		store.set({ items: [], loading: false, error: null });
	});
} catch {
	// store unavailable (SSR / test): skip
}

/**
 * Fetch the notifications list, reusing anything still fresh. Never rejects:
 * the failure is written to `state.error`, which both surfaces render, because
 * neither of them has a better thing to do with a rejection than show it.
 *
 * `force` skips the TTL and the inflight dedupe, the panel's open-refresh and
 * the poll want a real request; a second surface mounting at the same moment
 * shares it.
 */
export function loadNotifications(force = false): Promise<Entity.Notification[]> {
	if (!force && inflight) return inflight;
	const key = notificationsCacheKey();
	const requestGeneration = generation;

	// Paint the persisted list before deciding whether to fetch: opening the
	// panel right after a reload should not show "loading" over a cache that is
	// seconds old.
	if (!force && key && lastHydrated !== key) {
		lastHydrated = key;
		const cached = readCache(key);
		if (cached) {
			lastFetched = { key, at: cached.at };
			store.update((state) => ({ ...state, items: cached.items }));
			recordSeenIds(cached.items.map((n) => n.id));
		}
	}

	if (!force && key && lastFetched?.key === key && Date.now() - lastFetched.at <= CACHE_TTL_MS) {
		return Promise.resolve(get(store).items);
	}

	store.update((state) => ({ ...state, loading: state.items.length === 0, error: null }));

	const request: Promise<Entity.Notification[]> = getNotifications().then(
		(items) => {
			// A clear (or an account switch) happened while this was in flight.
			if (requestGeneration !== generation) return get(store).items;
			const requestKey = notificationsCacheKey();
			store.set({ items, loading: false, error: null });
			recordSeenIds(items.map((n) => n.id));
			if (requestKey) {
				lastFetched = { key: requestKey, at: Date.now() };
				writeCache(requestKey, items);
			}
			return items;
		},
		(error: unknown) => {
			if (requestGeneration !== generation) return get(store).items;
			const message = error instanceof Error ? error.message : 'Failed to load your notifications.';
			store.update((state) => ({ ...state, loading: false, error: message }));
			return get(store).items;
		}
	);

	inflight = request;
	void request.finally(() => {
		if (inflight === request) inflight = null;
	});
	return request;
}

/**
 * A streamed notification arrives. Prepended, deduped and capped; the newest id
 * also raises the read-state's `maxSeenId`, which is what the badge counts
 * against until the panel is opened.
 */
export function ingestNotification(notification: Entity.Notification): void {
	const current = get(store).items;
	if (current.some((item) => item.id === notification.id)) return;
	const items = [notification, ...current].slice(0, NOTIFICATIONS_LIMIT);
	store.update((state) => ({ ...state, items }));
	recordSeenIds([notification.id]);
	const key = notificationsCacheKey();
	if (key) writeCache(key, items);
}

/**
 * Empty the list without a request. Used by clear-all: the server has already
 * deleted the rows, so refetching could only race the deletion, and the
 * in-flight guard keeps the poll from painting them back.
 */
export function clearNotificationsLocal(): void {
	generation += 1;
	inflight = null;
	lastFetched = null;
	store.set({ items: [], loading: false, error: null });
	const key = notificationsCacheKey();
	if (key && typeof localStorage !== 'undefined') {
		try {
			localStorage.removeItem(key);
		} catch {
			// quota / private mode: nothing to clear
		}
	}
}

/** How many notifications are in the store right now (badge input, unread aside). */
export function notificationCount(): number {
	return get(store).items.length;
}

/**
 * Clear-all, as a single operation the UI can await.
 *
 * The order is the point:
 *
 * 1. the request goes first, so a failure leaves the list and the badge exactly
 *    as they were (the caller surfaces the error);
 * 2. on `clear`, the shared list is emptied *locally*, a refetch at this moment
 *    can only race the deletion, and the read state is reset and re-read, so
 *    the badge is 0 and the next marker publish starts from the server's own
 *    value rather than from a watermark over nothing;
 * 3. on `mark-read` (Firefish, where the endpoint deletes nothing) the rows
 *    stay and the watermark advances to the newest one, which is what the badge
 *    counts against.
 *
 * Never refetches: `clearLocal`'s generation also drops a poll that was already
 * in flight, so the deleted rows cannot be repainted a second later.
 */
export type ClearAllKind = 'clear' | 'mark-read';

export async function clearAllNotifications(kind: ClearAllKind = 'clear'): Promise<void> {
	await clearAllNotificationsOnServer();
	if (kind === 'mark-read') {
		markAllReadLocally();
		return;
	}
	clearNotificationsLocal();
	await resetAfterClear();
}

/**
 * Warm the list and the read marker during browser idle time rather than
 * waiting for the bell. `requestIdleCallback` degrades to a short
 * `setTimeout` where it is missing; with no `window` (SSR) this is a no-op.
 * Calling it repeatedly costs nothing once the cache is warm.
 *
 * The marker read comes first: it is one tiny request, and it decides whether
 * the list that follows counts as unread. Both are `GET`s, nothing here
 * publishes, so a boot that nobody looks at does not mark the account read.
 */
export function scheduleIdleNotificationsWarmup(): void {
	if (typeof window === 'undefined') return;
	if (warmupScheduled) return;
	warmupScheduled = true;
	const schedule: (cb: () => void) => void =
		'requestIdleCallback' in window
			? (cb) => window.requestIdleCallback(cb, { timeout: 5000 })
			: (cb) => setTimeout(cb, 1000);
	schedule(() => {
		void refreshMarker().catch(() => {});
		void loadNotifications().catch(() => {});
	});
}
