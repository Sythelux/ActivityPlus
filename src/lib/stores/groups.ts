import { writable, get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getFollowing } from '$lib/api';
import { groupAcctKey, homeServerHost } from '$lib/api/groups';
import { isDiscoveryPaused } from '$lib/api/rateLimit';

/**
 * Shared "my groups" store.
 *
 * The always-mounted shell (`+layout.svelte`) builds the `/groups` menubar
 * from the signed-in user's subscribed groups, a group is "subscribed" when
 * the user follows its Group actor (`joinGroup`/`getMembership` in
 * `$lib/api/groups.ts`; membership === `following`). There is no "my groups"
 * endpoint: megalodon has no groups API at all, so, like the lists store
 * this derives the set from the accounts the user follows.
 *
 * Two tiers, merged:
 * - Tier 1: accounts the follow list flags `group: true` (Pleroma/Akkoma/
 *   GoToSocial set it; Mastodon often leaves it null/absent, which is why
 *   `groups.ts` treats `group` as a hint, not a gate). Read with
 *   `getFollowing(id, { all: true })`, a bounded `max_id` walk, so the old
 *   silent "first 80 follows only" drop is gone.
 * - Tier 2: a persisted registry of group actors the app has resolved
 *   (`rememberGroup`, called when the user joins one). A Mastodon home server
 *   never flags a remote Pleroma group, so this is the only way such a group
 *   survives. Stored per server + account with NO TTL, surviving reloads and
 *   later sessions is the whole point of the tier.
 *
 * The registry is pruned only when the follow-list walk was `complete`. Pruning
 * against a capped walk would delete groups the loop simply never reached.
 *
 * The store starts empty and is only populated in the browser (SSR never
 * authenticates), so the first client render matches the server render.
 */
const store = writable<Entity.Account[]>([]);
const { subscribe, set, update } = store;

let inflight: Promise<Entity.Account[]> | null = null;

/**
 * Group actors known this session that the follow list may not flag. Mirror
 * of the persisted registry (`GROUPS_REGISTRY_PREFIX`), the Map is the hot
 * copy, localStorage is the durable one, so a join survives reload and later
 * sessions (tier 2 of #61).
 */
const knownGroups = new Map<string, Entity.Account>();

/** Durable registry of resolved group actors. NO TTL, a group stays known. */
const GROUPS_REGISTRY_PREFIX = 'activityplus.groups.registry.v1:';

export const groups = { subscribe };

/** localStorage key for the persisted registry of the current owner. */
function registryKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${GROUPS_REGISTRY_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

/** Read the persisted registry; a corrupt or foreign payload reads as empty. */
function readRegistry(): Entity.Account[] {
	if (typeof localStorage === 'undefined') return [];
	const key = registryKey();
	if (!key) return [];
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return [];
		const parsed = JSON.parse(raw) as unknown;
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(
			(account): account is Entity.Account =>
				Boolean(account) && typeof (account as Entity.Account).id === 'string'
		);
	} catch {
		return [];
	}
}

/** Overwrite the persisted registry. Fails safe on quota / private mode. */
function writeRegistry(accounts: Entity.Account[]): void {
	if (typeof localStorage === 'undefined') return;
	const key = registryKey();
	if (!key) return;
	try {
		if (accounts.length === 0) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(accounts));
	} catch {
		// quota, the registry is a cache of the follow list, not the source
	}
}

/**
 * Load the durable registry into the session Map and the store. Runs on every
 * owner change so a reload paints the remembered groups before the walk
 * resolves. Deliberately not TTL-gated: this tier exists to survive sessions.
 */
function hydrateRegistry(): void {
	const stored = readRegistry();
	if (stored.length === 0) return;
	for (const account of stored) knownGroups.set(account.id, account);
	update((current) => mergeById(current, stored));
}

/** The persisted registry as the current owner sees it (read-only). */
export function getKnownGroups(): Entity.Account[] {
	return [...knownGroups.values()];
}

/** Merge accounts by id, keeping the first occurrence of each. */
function mergeById(base: Entity.Account[], extra: Iterable<Entity.Account>): Entity.Account[] {
	const seen = new Set(base.map((account) => account.id));
	const merged = [...base];
	for (const account of extra) {
		if (!account?.id || seen.has(account.id)) continue;
		seen.add(account.id);
		merged.push(account);
	}
	return merged;
}

/**
 * Remember a group actor the app has resolved, so it appears in "My groups"
 * even when its server does not flag `group: true`. Called when the user joins
 * a group. Persisted (no TTL), so it survives reload and later sessions.
 */
export function rememberGroup(account: Entity.Account): void {
	if (!account?.id) return;
	knownGroups.set(account.id, account);
	update((current) => mergeById(current, [account]));
	writeRegistry([...knownGroups.values()]);
}

/**
 * Forget a group the user has left, so its tab disappears at once and the
 * durable registry does not resurrect it on the next load. Wired into the
 * profile-page unfollow path as well as `GroupTile`'s leave button.
 */
export function forgetGroup(accountId: string): void {
	if (!accountId) return;
	knownGroups.delete(accountId);
	update((current) => current.filter((account) => account.id !== accountId));
	writeRegistry([...knownGroups.values()]);
}

/**
 * Durable record of handles "Re-check" has already probed and rejected (not a
 * Group actor, or unreachable). Without this, `recheckCandidates` re-asks the
 * same handful of handles every click forever: the probe cap (20, a
 * cross-origin request each) always fills from the front of the follow list,
 * and a follow list of any real size has far more than 20 non-group accounts
 * near the front. A click that makes no progress reads as "Re-check is
 * broken" even though the walk and the probe are both working correctly, the
 * fix is remembering what was already asked, so the next click reaches the
 * NEXT 20 instead of the same 20. NO TTL, same reasoning as the registry: a
 * regular account does not spontaneously become a Group actor.
 */
const RECHECK_REJECTED_PREFIX = 'activityplus.groups.recheckRejected.v1:';

function rejectedKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${RECHECK_REJECTED_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

/** Handles already probed and rejected by a past Re-check run, for the current owner. */
export function getRejectedCandidates(): ReadonlySet<string> {
	if (typeof localStorage === 'undefined') return new Set();
	const key = rejectedKey();
	if (!key) return new Set();
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return new Set();
		const parsed = JSON.parse(raw) as unknown;
		if (!Array.isArray(parsed)) return new Set();
		return new Set(parsed.filter((acct): acct is string => typeof acct === 'string'));
	} catch {
		return new Set();
	}
}

/** Add handles to the rejected set after a Re-check probe comes back empty-handed on them. */
export function rememberRejectedCandidates(accts: readonly string[]): void {
	if (accts.length === 0 || typeof localStorage === 'undefined') return;
	const key = rejectedKey();
	if (!key) return;
	const merged = new Set(getRejectedCandidates());
	for (const acct of accts) merged.add(acct);
	try {
		localStorage.setItem(key, JSON.stringify([...merged]));
	} catch {
		// best-effort, a lost write just means those candidates get probed once more
	}
}

/** Replace the stored groups (e.g. after a fetch or a membership change). */
export function setGroups(next: Entity.Account[]): void {
	set(next);
}

/**
 * Fetch the signed-in user's subscribed groups. Concurrent calls share one
 * request; pass `force` to start a fresh fetch. Fails safe: on error the store
 * keeps its previous value (empty at startup) and the promise resolves to it.
 *
 * Stale-while-revalidate (Fix 6): like lists, persist the derived group set
 * per server + account (5 min), paint instantly, revalidate only with budget.
 */
const GROUPS_CACHE_TTL_MS = 5 * 60_000;
const GROUPS_CACHE_PREFIX = 'activityplus.groups.v1:';

function groupsCacheKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${GROUPS_CACHE_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

/**
 * The identities a follow-list walk actually saw, under both spellings an
 * account can arrive in. `ids` is the server's own account id; `accts` is the
 * canonical handle (`groupAcctKey`).
 */
export interface FollowedIdentities {
	ids: ReadonlySet<string>;
	accts: ReadonlySet<string>;
}

/**
 * Drop registry entries the follow list no longer contains, a group the user
 * has left. ONLY safe when the walk was `complete`: against a capped walk the
 * loop simply never reached those ids, so pruning would delete groups the user
 * still follows. An incomplete walk keeps the registry untouched.
 *
 * Matching is on **either** identity, not on `id` alone. The registry is fed
 * by `rememberGroup`, which takes whatever the caller resolved, a Mastodon
 * account (numeric id) or a bare ActivityPub actor document, whose `id` is the
 * actor URI (`https://pawb.social/c/gamedev`). The follow list only ever
 * answers with the server's numeric id, so an `id`-only match erased every
 * WebFinger-resolved group (tier 2 and tier 3) on the very next load, from the
 * store AND from the persisted registry. The handle is the one spelling both
 * sources agree on.
 *
 * Pure and exported so the prune gate is testable without a store or storage.
 */
export function reconcileRegistry(
	registry: readonly Entity.Account[],
	followed: FollowedIdentities,
	complete: boolean,
	homeHost: string | null = null
): Entity.Account[] {
	if (!complete) return [...registry];
	return registry.filter((account) => {
		if (followed.ids.has(account.id)) return true;
		const key = groupAcctKey(account.acct, homeHost);
		return key.length > 0 && followed.accts.has(key);
	});
}

let lastHydratedGroupsKey: string | null = null;
/** Registry hydration is per owner and has no TTL, same owner, never re-read. */
let lastHydratedRegistryKey: string | null = null;
/**
 * The last follow-list walk that actually completed, per owner. Unlike the
 * registry this is TTL-gated: it is what makes the TTL a *cache* rather than a
 * paint, so navigating between `/groups*` routes does not start a second
 * multi-page walk on top of the one the layout already ran.
 */
let lastFetched: { key: string; at: number } | null = null;

// Self-reset on logout / server / account switch (see lists.ts).
let lastSeenGroupsOwner: string | null = null;
try {
	auth.subscribe(() => {
		const owner = groupsCacheKey();
		if (owner !== lastSeenGroupsOwner) {
			lastSeenGroupsOwner = owner;
			lastHydratedGroupsKey = null;
			lastHydratedRegistryKey = null;
			lastFetched = null;
			inflight = null;
			// The registry is keyed per owner too, never leak the previous
			// account's groups into the new one.
			knownGroups.clear();
			set([]);
			hydrateRegistry();
		}
	});
} catch {
	// store unavailable, skip
}

export function loadGroups(force = false): Promise<Entity.Account[]> {
	if (!force && inflight) return inflight;
	const pendingKey = groupsCacheKey();
	// Durable registry first, and NOT TTL-gated: a group the app resolved must
	// still be there tomorrow. Painted before the walk so My groups is never
	// empty while the follow list is still in flight.
	if (pendingKey && lastHydratedRegistryKey !== pendingKey) {
		lastHydratedRegistryKey = pendingKey;
		hydrateRegistry();
	}
	if (!force && pendingKey && lastHydratedGroupsKey !== pendingKey) {
		lastHydratedGroupsKey = pendingKey;
		if (typeof localStorage !== 'undefined') {
			try {
				const key = groupsCacheKey();
				const raw = key ? localStorage.getItem(key) : null;
				if (raw) {
					const parsed = JSON.parse(raw) as { at: number; groups: Entity.Account[] };
					if (Array.isArray(parsed.groups) && Date.now() - parsed.at <= GROUPS_CACHE_TTL_MS) {
						set(mergeById(parsed.groups, knownGroups.values()));
						// A cache entry still inside its TTL means a walk already
						// ran for this owner and the value was painted. Seed the
						// fetch stamp from it, so a reload inside the same 5
						// minutes does not pay for the walk a second time.
						if (key) lastFetched = { key, at: parsed.at };
					}
				}
			} catch {
				// corrupt cache, fetch fresh
			}
		}
	}
	// TTL short-circuit. The cache above only PAINTED; without this the fetch
	// below ran unconditionally, so a multi-page walk was paid on every
	// authenticated load and again on every navigation into `/groups*`, the
	// layout's call and the page's own call only dedupe while they overlap, and
	// `inflight` is cleared as soon as the walk settles.
	//
	// A walk that failed never stamps `lastFetched`, so a rate-limited or
	// offline load still retries on the next call rather than waiting 5 minutes.
	if (!force && pendingKey && lastFetched?.key === pendingKey) {
		if (Date.now() - lastFetched.at <= GROUPS_CACHE_TTL_MS) {
			return Promise.resolve(get(store));
		}
	}
	if (!force && isDiscoveryPaused()) return Promise.resolve(get(store));
	const currentUser = get(auth).currentUserAccount;
	if (!currentUser?.id) return Promise.resolve(get(store));
	const requestOwner = groupsCacheKey();
	const request: Promise<Entity.Account[]> = getFollowing(currentUser.id, { all: true })
		.then(({ accounts, complete }) => {
			// Owner moved on while fetching, keep the new owner's store.
			if (requestOwner !== groupsCacheKey()) return get(store);
			const followedGroups = accounts.filter((account) => account.group === true);
			// Prune only on a complete walk, a capped walk would delete
			// groups the loop never reached. Matching is on id OR canonical
			// handle, because a WebFinger-resolved group carries an actor URI
			// where the follow list carries a numeric id.
			const homeHost = homeServerHost(get(auth).mastodonServerUri);
			const followedAccts = new Set<string>();
			for (const account of accounts) {
				const key = groupAcctKey(account.acct, homeHost);
				if (key) followedAccts.add(key);
			}
			const keptRegistry = reconcileRegistry(
				[...knownGroups.values()],
				{ ids: new Set(accounts.map((account) => account.id)), accts: followedAccts },
				complete,
				homeHost
			);
			knownGroups.clear();
			for (const account of keptRegistry) knownGroups.set(account.id, account);
			const next = mergeById(followedGroups, keptRegistry);
			set(next);
			writeRegistry(keptRegistry);
			// The TTL stamp is set whether or not the cache write below
			// succeeds. It used to live INSIDE the `try`, so a private-mode or
			// quota failure left `lastFetched` null: the budget silently
			// vanished and every authenticated load paid the walk again, with
			// nothing logged. The walk succeeded, stamp it.
			const at = Date.now();
			if (requestOwner) lastFetched = { key: requestOwner, at };
			if (typeof localStorage !== 'undefined') {
				try {
					const key = groupsCacheKey();
					if (key) localStorage.setItem(key, JSON.stringify({ at, groups: next }));
				} catch (e) {
					// The 5-minute cache is an optimisation; the durable registry
					// above is the one that has to survive. Surfaced rather than
					// swallowed, a silently lost cache write is exactly what
					// makes the request budget unaccountable.
					console.warn('[groups] follow-list cache not written', e);
				}
			}
			return next;
		})
		.catch(() => get(store));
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
