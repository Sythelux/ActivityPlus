import { writable, get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getFollowing, getFollowers } from '$lib/api';

/**
 * Shared cache of the signed-in user's OWN first-page following/followers.
 *
 * Several independent features each asked for the same plain `getFollowing(id)`
 * / `getFollowers(id)` page on their own mount (the list editor's "people you
 * follow", Explore's "people you might know" exclusion set), one request per
 * feature, every time it mounted, for data that barely changes minute to
 * minute. This is one TTL-cached, per-owner store instead, warmed during
 * browser idle time (`scheduleIdleConnectionsWarmup`, wired from the root
 * layout) so a feature that needs it on mount usually finds it already there.
 *
 * Deliberately NOT the Groups feature's bounded `{ all: true }` walk
 * (`$lib/stores/groups.ts`), that one tracks `complete` for a prune gate and
 * needs the WHOLE list, with its own TTL and a durable registry on top. This
 * is the plain first page (~80 accounts): good enough for "roughly who do I
 * follow / who follows me", not a source of truth for anything that prunes.
 */
const CACHE_TTL_MS = 5 * 60_000;

interface StoredPage {
	at: number;
	accounts: Entity.Account[];
}

export interface ConnectionCache {
	subscribe: ReturnType<typeof writable<Entity.Account[]>>['subscribe'];
	/**
	 * Cached-if-fresh for the current owner, otherwise fetches and caches page
	 * 1. Rejects like a plain `getFollowing`/`getFollowers` call on failure, a
	 * fire-and-forget caller (the idle warmup) is the one that should swallow
	 * it, not this shared cache on every caller's behalf.
	 */
	load(force?: boolean): Promise<Entity.Account[]>;
}

/** Exported so its TTL/persistence/dedup behavior is testable against an injected fetcher, without a network. */
export function createConnectionCache(
	storagePrefix: string,
	fetchPage: (accountId: string) => Promise<Entity.Account[]>
): ConnectionCache {
	const store = writable<Entity.Account[]>([]);
	let inflight: Promise<Entity.Account[]> | null = null;
	let lastFetched: { key: string; at: number } | null = null;
	let lastHydrated: string | null = null;

	function cacheKey(): string | null {
		try {
			const { mastodonServerUri, currentUserAccount } = get(auth);
			const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
			const accountId = currentUserAccount?.id ?? '';
			return server && accountId ? `${storagePrefix}${server}:${accountId}` : null;
		} catch {
			return null;
		}
	}

	// Self-reset on logout / server / account switch, never leak one
	// account's connections into another's view of this store.
	let lastSeenOwner: string | null = null;
	try {
		auth.subscribe(() => {
			const owner = cacheKey();
			if (owner !== lastSeenOwner) {
				lastSeenOwner = owner;
				lastFetched = null;
				lastHydrated = null;
				inflight = null;
				store.set([]);
			}
		});
	} catch {
		// store unavailable (SSR / test), skip
	}

	function load(force = false): Promise<Entity.Account[]> {
		if (!force && inflight) return inflight;
		const key = cacheKey();

		// Paint from the durable cache before deciding whether to fetch, a
		// reload should not show empty while an otherwise-fresh page is sitting
		// in localStorage from a few seconds ago.
		if (!force && key && lastHydrated !== key && typeof localStorage !== 'undefined') {
			lastHydrated = key;
			try {
				const raw = localStorage.getItem(key);
				if (raw) {
					const parsed = JSON.parse(raw) as StoredPage;
					if (Array.isArray(parsed.accounts) && Date.now() - parsed.at <= CACHE_TTL_MS) {
						store.set(parsed.accounts);
						lastFetched = { key, at: parsed.at };
					}
				}
			} catch {
				// corrupt cache, fetch fresh below
			}
		}

		if (!force && key && lastFetched?.key === key && Date.now() - lastFetched.at <= CACHE_TTL_MS) {
			return Promise.resolve(get(store));
		}

		const currentUser = get(auth).currentUserAccount;
		if (!currentUser?.id) return Promise.resolve(get(store));
		const requestKey = key;
		// Deliberately NOT swallowed here (unlike `loadGroups`'s menubar-only
		// callers): the list editor surfaces a fetch failure to the person
		// picking members, so this must reject like a plain `getFollowing` call
		// would. A fire-and-forget caller (the idle warmup) catches it instead.
		const request = fetchPage(currentUser.id).then((accounts) => {
			if (requestKey !== cacheKey()) return get(store); // owner moved on mid-request
			store.set(accounts);
			const at = Date.now();
			if (requestKey) {
				lastFetched = { key: requestKey, at };
				if (typeof localStorage !== 'undefined') {
					try {
						localStorage.setItem(requestKey, JSON.stringify({ at, accounts } satisfies StoredPage));
					} catch {
						// best-effort, the in-memory store still has it this session
					}
				}
			}
			return accounts;
		});
		inflight = request;
		void request.finally(() => {
			if (inflight === request) inflight = null;
		}).catch(() => {
			// bookkeeping only, the real rejection still propagates to callers
			// awaiting `request`/`inflight` directly.
		});
		return request;
	}

	return { subscribe: store.subscribe, load };
}

const followingCache = createConnectionCache('activityplus.myFollowing.v1:', (id) => getFollowing(id));
const followersCache = createConnectionCache('activityplus.myFollowers.v1:', (id) => getFollowers(id));

export const myFollowing = { subscribe: followingCache.subscribe };
export const myFollowers = { subscribe: followersCache.subscribe };
export const loadMyFollowing = followingCache.load;
export const loadMyFollowers = followersCache.load;

/**
 * Warm both caches during browser idle time rather than waiting for the
 * first feature that needs them. `requestIdleCallback` degrades to a short
 * `setTimeout` on engines without it (Safari); with no `window` (SSR) this is
 * a no-op. Each `load()` call still respects the TTL on its own, so calling
 * this repeatedly (e.g. once per route change) costs nothing once warm.
 */
export function scheduleIdleConnectionsWarmup(): void {
	if (typeof window === 'undefined') return;
	const schedule: (cb: () => void) => void =
		'requestIdleCallback' in window
			? (cb) => window.requestIdleCallback(cb, { timeout: 5000 })
			: (cb) => setTimeout(cb, 1000);
	schedule(() => {
		// Fire-and-forget: `load()` rejects like a plain fetch would (see
		// above) so a real caller can surface the failure, this one has none
		// to surface it to.
		void loadMyFollowing().catch(() => {});
		void loadMyFollowers().catch(() => {});
	});
}
