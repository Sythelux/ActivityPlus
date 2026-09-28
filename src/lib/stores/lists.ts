import { writable, get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { getLists } from '$lib/api';
import { auth } from '$lib/stores/auth';
import { isDiscoveryPaused } from '$lib/api/rateLimit';

/**
 * Shared lists (circles) store.
 *
 * The always-mounted shell (`+layout.svelte`) builds the home menubar from
 * the signed-in user's real lists, while `/lists` needs the same data for its
 * editor. One store means one fetch, and mutations on `/lists` push the new
 * array here so the shell tabs stay in sync.
 *
 * The store starts empty and is only populated in the browser (SSR never
 * authenticates), so the first client render matches the server render.
 */
const store = writable<Entity.List[]>([]);
const { subscribe, set } = store;

let inflight: Promise<Entity.List[]> | null = null;

export const lists = { subscribe };

/** Replace the stored lists (used by the `/lists` page after a mutation). */
export function setLists(next: Entity.List[]): void {
	set(next);
}

/**
 * Fetch the signed-in user's lists. Concurrent calls share one request; pass
 * `force` to start a fresh fetch. On failure the store keeps its previous
 * value and the error propagates to the caller.
 *
 * Stale-while-revalidate (Fix 6): the last good value is persisted per
 * server (5 min TTL), painted instantly on boot, and revalidated in the
 * background only when the breaker allows it, reloads and Vite HMR
 * full-reloads then cost nothing instead of repeating the boot.
 */
const LISTS_CACHE_TTL_MS = 5 * 60_000;
const LISTS_CACHE_PREFIX = 'activityplus.lists.v1:';

function listsCacheKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${LISTS_CACHE_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

function readListsCache(): Entity.List[] | null {
	if (typeof localStorage === 'undefined') return null;
	const key = listsCacheKey();
	if (!key) return null;
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as { at: number; lists: Entity.List[] };
		if (!Array.isArray(parsed.lists) || typeof parsed.at !== 'number') return null;
		if (Date.now() - parsed.at > LISTS_CACHE_TTL_MS) return null;
		return parsed.lists;
	} catch {
		return null;
	}
}

function writeListsCache(next: Entity.List[]): void {
	if (typeof localStorage === 'undefined') return;
	const key = listsCacheKey();
	if (!key) return;
	try {
		localStorage.setItem(key, JSON.stringify({ at: Date.now(), lists: next }));
	} catch {
		// quota, cache is optional
	}
}

let lastHydratedListsKey: string | null = null;

// Self-reset on logout / server / account switch: never show the previous
// grant's lists, and never let its in-flight fetch paint over the new one.
let lastSeenListsOwner: string | null = null;
function ownerKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${server}:${accountId}` : null;
	} catch {
		return null;
	}
}
try {
	auth.subscribe(() => {
		const owner = ownerKey();
		if (owner !== lastSeenListsOwner) {
			lastSeenListsOwner = owner;
			lastHydratedListsKey = null;
			inflight = null;
			set([]);
		}
	});
} catch {
	// store unavailable, skip
}

export function loadLists(force = false): Promise<Entity.List[]> {
	if (!force && inflight) return inflight;
	// Paint the persisted value instantly on first boot per server+account;
	// the network revalidation below replaces it when budget allows.
	const cacheKey = listsCacheKey();
	if (!force && cacheKey && lastHydratedListsKey !== cacheKey) {
		lastHydratedListsKey = cacheKey;
		const cached = readListsCache();
		if (cached) set(cached);
	}
	// Breaker open → serve what we have (cache above or previous value).
	if (!force && isDiscoveryPaused()) return Promise.resolve(get(store));
	const requestKey = listsCacheKey();
	const request: Promise<Entity.List[]> = getLists().then((next) => {
		// Owner moved on while fetching (logout/switch), drop the stale page.
		if (requestKey !== listsCacheKey()) return get(store);
		set(next);
		writeListsCache(next);
		return next;
	});
	inflight = request;
	// Clear the dedupe slot once settled, success or failure.
	void request.then(
		() => {
			if (inflight === request) inflight = null;
		},
		() => {
			if (inflight === request) inflight = null;
		}
	);
	return request;
}
