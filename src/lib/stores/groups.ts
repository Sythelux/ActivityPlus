import { writable, get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getFollowing } from '$lib/api';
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
 * Heuristic, stated honestly:
 * - `getFollowing` returns ONE bounded page (up to 80 accounts). The follow
 *   list can be huge, so we deliberately do not paginate.
 * - An account counts as a group when the server flags it `group: true`
 *   (Pleroma/Akkoma/GoToSocial set it; Mastodon often leaves it null/absent
 *   which is why `groups.ts` treats `group` as a hint, not a gate).
 * - Groups the app resolves this session (see `rememberGroup`, called when the
 *   user joins one) are merged in, so a group on a server that does not flag
 *   its actors still gets a menubar tab once the user subscribes.
 *
 * The store starts empty and is only populated in the browser (SSR never
 * authenticates), so the first client render matches the server render.
 */
const store = writable<Entity.Account[]>([]);
const { subscribe, set, update } = store;

let inflight: Promise<Entity.Account[]> | null = null;

/** Group actors learned this session that the follow list may not flag. */
const knownGroups = new Map<string, Entity.Account>();

export const groups = { subscribe };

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
 * Remember a group actor the app has resolved, so it appears in the menubar
 * even when its server does not flag `group: true`. Called when the user joins
 * a group. In-memory for the session; a later `loadGroups()` folds it in.
 */
export function rememberGroup(account: Entity.Account): void {
	if (!account?.id) return;
	knownGroups.set(account.id, account);
	update((current) => mergeById(current, [account]));
}

/** Forget a group the user has left, so its menubar tab disappears at once. */
export function forgetGroup(accountId: string): void {
	if (!accountId) return;
	knownGroups.delete(accountId);
	update((current) => current.filter((account) => account.id !== accountId));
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

let lastHydratedGroupsKey: string | null = null;

// Self-reset on logout / server / account switch (see lists.ts).
let lastSeenGroupsOwner: string | null = null;
try {
	auth.subscribe(() => {
		const owner = groupsCacheKey();
		if (owner !== lastSeenGroupsOwner) {
			lastSeenGroupsOwner = owner;
			lastHydratedGroupsKey = null;
			inflight = null;
			set([]);
		}
	});
} catch {
	// store unavailable, skip
}

export function loadGroups(force = false): Promise<Entity.Account[]> {
	if (!force && inflight) return inflight;
	const pendingKey = groupsCacheKey();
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
					}
				}
			} catch {
				// corrupt cache, fetch fresh
			}
		}
	}
	if (!force && isDiscoveryPaused()) return Promise.resolve(get(store));
	const currentUser = get(auth).currentUserAccount;
	if (!currentUser?.id) return Promise.resolve(get(store));
	const requestOwner = groupsCacheKey();
	const request: Promise<Entity.Account[]> = getFollowing(currentUser.id)
		.then((accounts) => {
			// Owner moved on while fetching, keep the new owner's store.
			if (requestOwner !== groupsCacheKey()) return get(store);
			const followedGroups = accounts.filter((account) => account.group === true);
			const next = mergeById(followedGroups, knownGroups.values());
			set(next);
			if (typeof localStorage !== 'undefined') {
				try {
					const key = groupsCacheKey();
					if (key) localStorage.setItem(key, JSON.stringify({ at: Date.now(), groups: next }));
				} catch {
					// quota, optional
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
