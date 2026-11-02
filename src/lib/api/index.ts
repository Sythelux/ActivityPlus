import { get } from 'svelte/store';
import generator from 'megalodon';
import type { Entity, MegalodonInterface, WebSocketInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getSNSSync, detectSNS, type SNSType } from './detect';
import { gateFetch, guardAppCall, noteAppError } from './http';
import { readAcctCache, writeAcctCache, clearAcctCache } from './acctCache';
import { StreamHub } from './stream';
import type { StreamHandle, TimelineStreamKind } from './stream';

export { clearAcctCache };

/**
 * Build a configured megalodon client from the current auth state.
 * Components should use this instead of reaching into megalodon directly.
 *
 * Throws a clear error when required auth state is missing so callers can
 * surface it instead of silently getting an anonymous/empty client.
 */
export function createClient(): MegalodonInterface {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) {
		throw new Error('No server configured. Sign in to continue.');
	}
	if (!accessToken) {
		throw new Error('You are not signed in. Sign in to view your timeline.');
	}
	const sns: SNSType = getSNSSync(mastodonServerUri);
	return generator(sns, mastodonServerUri, accessToken);
}

export async function createClientAsync(): Promise<MegalodonInterface> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured. Sign in to continue.');
	if (!accessToken) throw new Error('You are not signed in. Sign in to view your timeline.');
	const sns = await detectSNS(mastodonServerUri);
	return generator(sns, mastodonServerUri, accessToken);
}

export function getDetectedSNS(): SNSType {
	const { mastodonServerUri } = get(auth);
	return getSNSSync(mastodonServerUri);
}

/**
 * Pagination cursor shared by the timeline helpers. Named after megalodon's
 * (snake_case) option, which every adapter forwards to `?max_id=`.
 */
export interface TimelinePage {
	/** Return only statuses OLDER than this id, the oldest id already held. */
	max_id?: string;
}

/** How many statuses each timeline page asks for. */
const TIMELINE_PAGE_SIZE = 40;

/** getAccountByAcct cache (Fix 8) lives in ./acctCache (leaf, server-scoped). */

function acctServer(): string {
	try {
		return get(auth).mastodonServerUri ?? '';
	} catch {
		return '';
	}
}

/** Convenience: fetch the authenticated user's home timeline, newest first. */
export async function getHomeTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getHomeTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** The last status of each recent direct conversation (megalodon `getConversationTimeline`), newest first. */
export async function getDirectConversationStatuses(limit = 40): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getConversationTimeline({ limit });
		return res.data.map((c) => c.last_status).filter((s): s is Entity.Status => s !== null);
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Convenience: fetch the federated public timeline, newest first. */
export async function getPublicTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getPublicTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Convenience: fetch the local (same-instance) timeline, newest first. */
export async function getLocalTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getLocalTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Convenience: fetch the authenticated user's notifications, newest first. */
export async function getNotifications(): Promise<Entity.Notification[]> {
	const client = createClient();
	const res = await client.getNotifications({ limit: 40 });
	return res.data;
}

/**
 * Resolve a fediverse handle (`acct`, e.g. `user@instance` or `user`) to an
 * `Entity.Account`. Uses megalodon's account search with `resolve: true` so
 * remote handles are looked up across the network. Picks the exact acct match
 * when the search returns several candidates, falling back to the first hit.
 */
export async function getAccountByAcct(acct: string): Promise<Entity.Account> {
	const normalized = acct.startsWith('@') ? acct.slice(1) : acct;
	const server = acctServer();
	const cached = readAcctCache(server, normalized);
	if (cached) return cached;
	guardAppCall();
	// GoToSocial has no searchAccount, fall back to lookupAccount
	const sns = getDetectedSNS();
	if (sns === 'gotosocial') {
		try {
			const client = createClient();
			const res = await client.lookupAccount(normalized);
			writeAcctCache(server, normalized, res.data);
			return res.data;
		} catch {
			// try search as last resort (some proxies), failure counting
			// happens once, on the final throw below, not per attempt
		}
	}
	const client = createClient();
	try {
		const res = await client.searchAccount(normalized, { resolve: true, limit: 10 });
		const matches = res.data;
		if (!matches || matches.length === 0) throw new Error(`Account @${normalized} was not found.`);
		const exact = matches.find((a) => a.acct.toLowerCase() === normalized.toLowerCase());
		const account = exact ?? matches[0];
		writeAcctCache(server, normalized, account);
		return account;
	} catch (e) {
		// GTS fallback: lookupAccount
		if (sns === 'gotosocial' || (e instanceof Error && e.message.includes('does not support searchAccount'))) {
			try {
				const res2 = await createClient().lookupAccount(normalized);
				writeAcctCache(server, normalized, res2.data);
				return res2.data;
			} catch (e2) {
				noteAppError(e2);
				throw e2;
			}
		}
		noteAppError(e);
		throw e;
	}
}

/**
 * Live account suggestions for the composer's "To:" field (issue #72, the old network's
 * "+Name or email" audience picker). Deliberately NOT `resolve: true` by
 * default: that does a WebFinger round-trip for unknown remote handles,
 * too slow to fire on every keystroke (same "no network burst per
 * keystroke" rule as the Nominatim place search). Pass `resolve: true` only
 * for an explicit action (e.g. the user pressing Enter on a full handle the
 * local search didn't find), never from a live-typing callback.
 */
export async function searchAccounts(
	query: string,
	options: { limit?: number; resolve?: boolean } = {}
): Promise<Entity.Account[]> {
	const normalized = query.replace(/^[+@]/, '').trim();
	if (!normalized) return [];
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.searchAccount(normalized, {
			resolve: Boolean(options.resolve),
			limit: options.limit ?? 6
		});
		return res.data;
	} catch (e) {
		noteAppError(e);
		return [];
	}
}

/**
 * Fetch an account's own statuses (its posts), newest first.
 * `onlyMedia` backs the profile Photos/Videos tabs (`only_media=true`);
 * `maxId` pages older results (Load more).
 */
export async function getAccountStatuses(
	accountId: string,
	options: { onlyMedia?: boolean; maxId?: string; limit?: number } = {}
): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getAccountStatuses(accountId, {
			exclude_replies: false,
			limit: options.limit ?? 40,
			only_media: Boolean(options.onlyMedia),
			max_id: options.maxId
		});
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Fetch a single account by id (used to resolve muted-user entries on the settings page). */
export async function getAccount(id: string): Promise<Entity.Account> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getAccount(id);
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Fetch a single status by id (the status detail page entry point). */
export async function getStatus(id: string): Promise<Entity.Status> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getStatus(id);
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/**
 * Fetch a status's thread context: `ancestors` (older replies leading up to
 * the status) and `descendants` (replies to it, newest-first from the API).
 */
export async function getStatusContext(id: string): Promise<Entity.Context> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getStatusContext(id);
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/**
 * Resolve a remote status by its public URL/URI through the home server's
 * search (`resolve: true` fetches and caches a local copy if it doesn't have
 * one yet). Used by the event detail page (issue #63) to find the home
 * server's copy of an event status from the `uri` in its own route param, a
 * page reload has no in-memory `Entity.Status` to read from the timeline.
 * `null` when nothing resolves (private, deleted, or an unreachable origin).
 */
export async function resolveStatusByUrl(url: string): Promise<Entity.Status | null> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.search(url, { type: 'statuses', resolve: true, limit: 1 });
		return res.data.statuses[0] ?? null;
	} catch (e) {
		noteAppError(e);
		return null;
	}
}

/** Boost (reblog) a status. Returns the updated status. */
export async function reblogStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.reblogStatus(id);
	return res.data;
}

/** Undo a boost (reblog). Returns the updated status. */
export async function unreblogStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.unreblogStatus(id);
	return res.data;
}

/** Favourite a status. Returns the updated status. */
export async function favouriteStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.favouriteStatus(id);
	return res.data;
}

/** Undo a favourite. Returns the updated status. */
export async function unfavouriteStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.unfavouriteStatus(id);
	return res.data;
}

/** Bookmark a status (`POST /api/v1/statuses/:id/bookmark`). Returns the updated status. */
export async function bookmarkStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.bookmarkStatus(id);
	return res.data;
}

/** Remove a bookmark. Returns the updated status. */
export async function unbookmarkStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.unbookmarkStatus(id);
	return res.data;
}

/** Delete a status (own posts only). */
export async function deleteStatus(id: string): Promise<void> {
	const client = createClient();
	await client.deleteStatus(id);
}

/** Mute a status so its notifications stop (`POST /api/v1/statuses/:id/mute`). */
export async function muteStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.muteStatus(id);
	return res.data;
}

/** Undo a status mute (`POST /api/v1/statuses/:id/unmute`). */
export async function unmuteStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.unmuteStatus(id);
	return res.data;
}

/** Block an account (`POST /api/v1/accounts/:id/block`). */
export async function blockAccount(id: string): Promise<Entity.Relationship> {
	const client = createClient();
	const res = await client.blockAccount(id);
	return res.data;
}

/**
 * Publish a new status (toot) as the signed-in user.
 * Ported from the old `postStatus` Vuex action (src.bak/store/actions.ts),
 * the compose dialog calls this with the drafted text + visibility.
 */
export async function postStatus(params: {
	status: string;
	visibility: Entity.StatusVisibility;
	spoiler_text?: string;
	sensitive?: boolean;
	media_ids?: string[];
	in_reply_to_id?: string;
}): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.postStatus(params.status, {
		visibility: params.visibility,
		spoiler_text: params.spoiler_text,
		sensitive: params.sensitive,
		media_ids: params.media_ids,
		in_reply_to_id: params.in_reply_to_id
	});
	return res.data as Entity.Status;
}

/** Fetch the relationship between the signed-in user and an account. */
export async function getRelationship(accountId: string): Promise<Entity.Relationship> {
	const client = createClient();
	const res = await client.getRelationship(accountId);
	return res.data;
}

/**
 * Batch per-item relationship lookups (architecture §4): one
 * `GET /api/v1/accounts/relationships?id[]=…` instead of N `getRelationship`
 * calls for account pages, group tiles and popovers. Order follows `ids`
 * (unknown ids yield `null`); empty in, empty out: never throws for empty.
 */
export async function getRelationships(ids: string[]): Promise<(Entity.Relationship | null)[]> {
	const clean = [...new Set(ids.filter(Boolean))];
	if (clean.length === 0) return [];
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getRelationships(clean);
		const byId = new Map((res.data ?? []).map((r) => [r.id, r]));
		return clean.map((id) => byId.get(id) ?? null);
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Follow an account. Returns the updated relationship. */
export async function followAccount(accountId: string): Promise<Entity.Relationship> {
	const client = createClient();
	const res = await client.followAccount(accountId);
	return res.data;
}

/** Unfollow an account. Returns the updated relationship. */
export async function unfollowAccount(accountId: string): Promise<Entity.Relationship> {
	const client = createClient();
	const res = await client.unfollowAccount(accountId);
	return res.data;
}

// --- Lists ---

function isNotImplemented(e: unknown): boolean {
	return e instanceof Error && /does not support|NotImplemented/i.test(e.message);
}

/** Fetch all of the authenticated user's lists. */
export async function getLists(): Promise<Entity.List[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') return [];
	guardAppCall();
	const client = createClient();
	try {
		const res = await client.getLists();
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) return [];
		noteAppError(e);
		throw e;
	}
}

/** Fetch a single list by id. */
export async function getList(id: string): Promise<Entity.List> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getList(id);
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Create a new list with the given title. Returns the created list. */
export async function createList(title: string): Promise<Entity.List> {
	const client = createClient();
	const res = await client.createList(title);
	return res.data;
}

/** Rename a list. Returns the updated list. */
export async function updateList(id: string, title: string): Promise<Entity.List> {
	const client = createClient();
	const res = await client.updateList(id, title);
	return res.data;
}

/** Delete a list by id. */
export async function deleteList(id: string): Promise<void> {
	const client = createClient();
	await client.deleteList(id);
}

/** Fetch the accounts (members) in a list. */
export async function getAccountsInList(id: string): Promise<Entity.Account[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getAccountsInList(id, { limit: 200 });
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/** Add an account to a list by id. */
export async function addAccountToList(listId: string, accountId: string): Promise<void> {
	const client = createClient();
	await client.addAccountsToList(listId, [accountId]);
}

/**
 * Add several accounts to a list in one request: the list editor's
 * drag-and-drop drops a whole selection at once. Mastodon only accepts
 * accounts the user already follows.
 */
export async function addAccountsToList(listId: string, accountIds: string[]): Promise<void> {
	if (accountIds.length === 0) return;
	const client = createClient();
	await client.addAccountsToList(listId, accountIds);
}

/** Remove an account from a list by id. */
export async function removeAccountFromList(listId: string, accountId: string): Promise<void> {
	const client = createClient();
	await client.deleteAccountsFromList(listId, [accountId]);
}

/** The lists of the signed-in user that contain the given account. */
export async function getAccountLists(accountId: string): Promise<Entity.List[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') return [];
	guardAppCall();
	const client = createClient();
	try {
		const res = await client.getAccountLists(accountId);
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) return [];
		noteAppError(e);
		throw e;
	}
}

/** Page size of a follow-list walk, the same bound the single page used. */
const FOLLOWING_PAGE_SIZE = 80;
/** Hard cap on pages walked by `getFollowing(id, { all: true })`: 3 x 80 = 240 accounts. */
const FOLLOWING_MAX_PAGES = 3;
/**
 * Pause between walk pages. A 3-page walk is 3 back-to-back requests against
 * the user's own home server, which is exactly the burst this walk exists to
 * avoid; the whole walk costs ~0.5s of waiting, once.
 */
const FOLLOWING_PAGE_DELAY_MS = 250;

export interface FollowingPage {
	accounts: Entity.Account[];
	/**
	 * False when the walk stopped early: the page cap was hit, the cursor
	 * stopped moving, or a page request failed. A consumer that derives a set
	 * from this must not treat an incomplete walk as authoritative.
	 */
	complete: boolean;
}

/** One follow-list page: the accounts, and what the `Link` header said. */
export interface FollowingPageResult {
	accounts: Entity.Account[];
	/**
	 * Whether the server advertised a further page: `Link: <…>; rel="next"`.
	 * `undefined` when the response carried no `Link` header at all, in which
	 * case the walk falls back to page length, and trusts a short page only
	 * after a full page has proved the server can fill one.
	 */
	hasNext?: boolean;
	/**
	 * The real pagination cursor, parsed from `Link: <…max_id=X…>; rel="next"`.
	 * `following`/`followers` lists paginate by the **Follow relationship's own
	 * row id**, NOT the followed account's id (unlike every snowflake-ordered
	 * timeline, where the last item's id doubles as the next cursor). Passing an
	 * account id as `max_id` here filters against the wrong column: a followed
	 * account's id is a huge snowflake, far larger than any relationship id, so
	 * "relationship id < that" matches every row and the server just returns
	 * page 1 again: the walk looks "stuck" forever. `undefined` when the
	 * header is missing or unparsable; the walk then falls back to the last
	 * account's id (wrong for this endpoint, but better than not advancing at
	 * all when a caller's test double does not model a Link header).
	 */
	nextMaxId?: string;
}

/** One follow-list page request: the oldest id already held, or undefined. */
export type FollowingFetcher = (maxId: string | undefined) => Promise<FollowingPageResult>;

/**
 * Does a Mastodon-style `Link` header advertise another page?
 *
 * `rel="next"` is the only authoritative "there is more" signal: a *short* page
 * only proves exhaustion if the server honoured `limit: 80`, and an instance
 * with a lower `limits.max_limit` (or a proxy, or an adapter with its own cap)
 * answers with 40 of 120 and would silently end the walk after one request.
 * megalodon hands the raw header through on the response
 * (`Response<T>.headers`, see `node_modules/megalodon/lib/esm/response.d.ts`,
 * read by `urlToAccounts` in `mastodon.js`), so this is a string test, not a
 * re-walk of the URL.
 */
export function linkHasNext(link: unknown): boolean {
	if (typeof link !== 'string' || !link) return false;
	return /;\s*rel\s*=\s*"?next"?/i.test(link);
}

/**
 * Extract the `max_id` query param from the `rel="next"` entry of a
 * Mastodon-style `Link` header. This is the only correct next-page cursor for
 * `following`/`followers` (see `FollowingPageResult.nextMaxId`); `undefined`
 * when there is no `rel="next"` entry, its URL has no `max_id`, or the URL
 * does not parse.
 */
export function parseNextMaxId(link: unknown): string | undefined {
	if (typeof link !== 'string' || !link) return undefined;
	for (const part of link.split(',')) {
		if (!/rel\s*=\s*"?next"?/i.test(part)) continue;
		const urlMatch = part.match(/<([^>]+)>/);
		if (!urlMatch) continue;
		try {
			return new URL(urlMatch[1]).searchParams.get('max_id') ?? undefined;
		} catch {
			return undefined;
		}
	}
	return undefined;
}

/**
 * Walk the follow list backwards with `max_id`, at most `FOLLOWING_MAX_PAGES`
 * pages, deduping by id and pausing `FOLLOWING_PAGE_DELAY_MS` between pages.
 *
 * megalodon's own `get_all` is deliberately NOT used: the Pleroma adapter's
 * `getAccountFollowing` ignores it (it has no `urlToAccounts` helper, see
 * `node_modules/megalodon/lib/esm/pleroma.js`), so `get_all` is a silent
 * single-page no-op on exactly the servers most likely to host groups: while
 * the TS interface still declares the flag, so nothing fails to compile. It is
 * also unbounded. An explicit `max_id` walk behaves identically on every
 * adapter and stays inside the cold-request budget.
 *
 * `complete` is decided by `Link: rel="next"`, NOT by a short page. A short
 * page is only the end of the list when the server honoured the requested
 * `limit`; anything clamping below it turns the short page into a silent
 * truncation *and* arms the caller's prune gate against a partial view.
 *
 * A response with no `Link` header at all (an adapter that drops it) leaves
 * page length as the only signal, and on the FIRST page that signal is
 * ambiguous: "fewer than 80" reads the same for an account that follows 3
 * people and for an instance that clamps to 40 of 120. The two errors are not
 * symmetric, which is what decides the fallback. A false `complete: true` arms
 * the prune gate against a partial view and deletes a group the user still
 * follows: silent, and not self-healing. A false `complete: false` costs at
 * most one request the walk would not otherwise have made, and the cost is a
 * registry entry left behind by an out-of-app leave, which every in-app leave
 * already clears through `forgetGroup`. So the short page is trusted only once
 * a FULL page earlier in the same walk has proved this server can fill one;
 * before that, the walk stops and reports `complete: false`.
 *
 * A failing page ends the walk and reports `complete: false` rather than
 * throwing: the pages already read are still worth keeping.
 */
export async function collectFollowing(fetchPage: FollowingFetcher): Promise<FollowingPage> {
	const accounts: Entity.Account[] = [];
	const seen = new Set<string>();
	let maxId: string | undefined;
	let sawFullPage = false;
	for (let page = 0; page < FOLLOWING_MAX_PAGES; page += 1) {
		let result: FollowingPageResult;
		try {
			result = await fetchPage(maxId);
		} catch {
			return { accounts, complete: false };
		}
		const batch = Array.isArray(result?.accounts) ? result.accounts : [];
		for (const account of batch) {
			if (!account?.id || seen.has(account.id)) continue;
			seen.add(account.id);
			accounts.push(account);
		}
		if (batch.length >= FOLLOWING_PAGE_SIZE) sawFullPage = true;
		if (result?.hasNext === false) return { accounts, complete: true };
		if (result?.hasNext === undefined && batch.length < FOLLOWING_PAGE_SIZE) {
			// An empty page is unambiguous, the walk starts at the newest
			// follow, so nothing at all means there is nothing to walk back to.
			// Everything else needs the full-page proof above.
			if (batch.length === 0) return { accounts, complete: true };
			return { accounts, complete: sawFullPage };
		}
		// Prefer the server's own next-page cursor (the Follow relationship id)
		// over the last account's id, see `FollowingPageResult.nextMaxId`. The
		// account-id fallback only exists for callers whose test double does not
		// model a `Link` header; on the real endpoint it never advances the walk.
		const nextCursor = result.nextMaxId ?? batch[batch.length - 1]?.id;
		if (!nextCursor || nextCursor === maxId) return { accounts, complete: false };
		maxId = nextCursor;
		if (page < FOLLOWING_MAX_PAGES - 1) {
			await new Promise((resolve) => setTimeout(resolve, FOLLOWING_PAGE_DELAY_MS));
		}
	}
	return { accounts, complete: false };
}

export interface GetFollowingOptions {
	/**
	 * Walk the whole follow list (bounded to 3 x 80 accounts) instead of one
	 * page. Off by default: the rank context and the list editor must stay a
	 * single request. With `all: true` the result is a `FollowingPage` so the
	 * caller knows whether the walk saw everything.
	 */
	all?: boolean;
	/** Page size for a single, non-walking request. Defaults to 80. */
	limit?: number;
}

export async function getFollowing(accountId: string): Promise<Entity.Account[]>;
export async function getFollowing(accountId: string, limit: number): Promise<Entity.Account[]>;
export async function getFollowing(accountId: string, options: { all: true }): Promise<FollowingPage>;
export async function getFollowing(
	accountId: string,
	options: GetFollowingOptions
): Promise<Entity.Account[] | FollowingPage>;
export async function getFollowing(
	accountId: string,
	arg: number | GetFollowingOptions = {}
): Promise<Entity.Account[] | FollowingPage> {
	const options: GetFollowingOptions = typeof arg === 'number' ? { limit: arg } : arg;
	guardAppCall();
	try {
		const client = createClient();
		if (!options.all) {
			const res = await client.getAccountFollowing(accountId, {
				limit: options.limit ?? FOLLOWING_PAGE_SIZE
			});
			return res.data;
		}
		return await collectFollowing(async (maxId) => {
			const res = await client.getAccountFollowing(accountId, {
				limit: FOLLOWING_PAGE_SIZE,
				max_id: maxId
			});
			// No `Link` header at all → `hasNext` stays undefined and the walk
			// falls back to page length, without a full-page proof.
			const link = (res.headers as { link?: unknown } | undefined)?.link;
			return {
				accounts: Array.isArray(res.data) ? res.data : [],
				hasNext: typeof link === 'string' ? linkHasNext(link) : undefined,
				nextMaxId: parseNextMaxId(link)
			};
		});
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/**
 * Accounts following the given account (first page). Remote servers
 * frequently hide this list (403): callers treat it as best-effort.
 */
export interface PeoplePage {
	accounts: Entity.Account[];
	/** Cursor for the next page (from the `Link` header), or undefined at the end. */
	nextMaxId?: string;
}

/**
 * One page of an account's following or followers list (issue #70). The
 * cursor comes from the `Link` header: these lists page by relationship id,
 * not by account id, so the last account's id is the wrong cursor
 * (learnings/servers.md). Throws on a refused request so the caller can tell
 * "hidden" from "empty".
 */
export async function getPeoplePage(
	accountId: string,
	kind: 'following' | 'followers',
	maxId?: string
): Promise<PeoplePage> {
	guardAppCall();
	try {
		const client = createClient();
		const options = { limit: FOLLOWING_PAGE_SIZE, max_id: maxId };
		const res =
			kind === 'following'
				? await client.getAccountFollowing(accountId, options)
				: await client.getAccountFollowers(accountId, options);
		const link = (res.headers as { link?: unknown } | undefined)?.link;
		return {
			accounts: Array.isArray(res.data) ? res.data : [],
			nextMaxId: linkHasNext(link) ? parseNextMaxId(link) : undefined
		};
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

export async function getFollowers(accountId: string, limit = 80): Promise<Entity.Account[]> {
	const client = createClient();
	const res = await client.getAccountFollowers(accountId, { limit });
	return res.data;
}

/**
 * Accounts the signed-in user follows that also follow the given account,
 * Mastodon's `GET /api/v1/accounts/familiar_followers?id[]=…` ("followed by
 * people you follow"). One small request, and the correct overlap (unlike
 * intersecting two capped following lists). Megalodon has no wrapper, so this
 * uses `fetch`. Best-effort: unsupported/older servers 404 → the caller gets [].
 */
export async function getFamiliarFollowers(accountId: string): Promise<Entity.Account[]> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri || !accessToken) return [];

	const url = new URL(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/accounts/familiar_followers`
	);
	url.searchParams.append('id[]', accountId);
	const res = await gateFetch(url.toString(), {
		headers: { Authorization: `Bearer ${accessToken}` }
	});
	if (!res.ok) {
		throw new Error(`Could not load familiar followers (${res.status}).`);
	}
	const data = (await res.json()) as Array<{ id: string; accounts: Entity.Account[] }>;
	const match = data.find((entry) => entry.id === accountId);
	return match?.accounts ?? [];
}

/**
 * Update the signed-in user's avatar and/or cover. Megalodon's
 * `updateCredentials` sends JSON, but Mastodon wants multipart for image
 * uploads, so this posts the FormData with `fetch` directly. Returns the
 * updated account.
 */
export async function updateProfileImages(images: {
	avatar?: Blob;
	header?: Blob;
}): Promise<Entity.Account> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured. Sign in to continue.');
	if (!accessToken) throw new Error('You are not signed in. Sign in to continue.');

	const form = new FormData();
	if (images.avatar) form.append('avatar', images.avatar, 'avatar.jpg');
	if (images.header) form.append('header', images.header, 'header.jpg');

	const res = await gateFetch(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/accounts/update_credentials`,
		{
			method: 'PATCH',
			priority: 'user',
			headers: { Authorization: `Bearer ${accessToken}` },
			body: form
		}
	);
	if (!res.ok) {
		throw new Error(`Could not save the profile image (${res.status}).`);
	}
	return (await res.json()) as Entity.Account;
}

/**
 * Upload a photo/video for a new status. Returns the attachment whose `id`
 * goes into `postStatus({ media_ids })`. Large files may come back as an
 * AsyncAttachment (still processing): its id is already valid for posting.
 */
export async function uploadMedia(file: File): Promise<{ id: string }> {
	const client = createClient();
	const res = await client.uploadMedia(file);
	return { id: res.data.id };
}

/** Fetch a list's (circle's) timeline, newest first. */
export async function getListTimeline(
	listId: string,
	page: TimelinePage = {}
): Promise<Entity.Status[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') throw new Error('Lists are not supported on Pixelfed.');
	guardAppCall();
	const client = createClient();
	try {
		const res = await client.getListTimeline(listId, {
			limit: TIMELINE_PAGE_SIZE,
			max_id: page.max_id
		});
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) throw new Error('Lists are not supported on this server.');
		noteAppError(e);
		throw e;
	}
}

// --- Account settings (server-side preferences) ---

/**
 * The mutable server-side account settings backed by
 * `PATCH /api/v1/accounts/update_credentials`. `privacy`/`sensitive` land in
 * the nested `source` object; the rest are top-level. Kept as a dedicated
 * shape (rather than leaning on megalodon's `updateCredentials`) because the
 * Mastodon endpoint also accepts `indexable` / `hide_collections`, which the
 * megalodon typings do not expose.
 */
export interface AccountSettingsPatch {
	/** Default visibility of new posts (`source.privacy`). */
	privacy?: Entity.StatusVisibility;
	/** Mark media sensitive by default (`source.sensitive`). */
	sensitive?: boolean;
	/** Manually approve followers (`locked`). */
	locked?: boolean;
	/** Show the account in the profile directory and search (`discoverable`). */
	discoverable?: boolean;
	/** Allow search engines to index the profile (`indexable`). */
	indexable?: boolean;
	/** Hide the followers/following collections from visitors (`hide_collections`). */
	hideCollections?: boolean;
}

/**
 * Update the signed-in user's account settings and return the fresh account.
 * Uses raw fetch (like `updateProfileImages`) so the nested `source` and the
 * `indexable` / `hide_collections` fields can be sent as JSON.
 */
export async function updateAccountSettings(
	patch: AccountSettingsPatch
): Promise<Entity.Account> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured. Sign in to continue.');
	if (!accessToken) throw new Error('You are not signed in. Sign in to continue.');

	const body: Record<string, unknown> = {};
	if (patch.discoverable !== undefined) body.discoverable = patch.discoverable;
	if (patch.locked !== undefined) body.locked = patch.locked;
	if (patch.indexable !== undefined) body.indexable = patch.indexable;
	if (patch.hideCollections !== undefined) body.hide_collections = patch.hideCollections;
	const source: Record<string, unknown> = {};
	if (patch.privacy !== undefined) source.privacy = patch.privacy;
	if (patch.sensitive !== undefined) source.sensitive = patch.sensitive;
	if (Object.keys(source).length > 0) body.source = source;

	const res = await gateFetch(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/accounts/update_credentials`,
		{
			method: 'PATCH',
			priority: 'user',
			headers: {
				Authorization: `Bearer ${accessToken}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(body)
		}
	);
	if (!res.ok) {
		throw new Error(`Could not save account settings (${res.status}).`);
	}
	return (await res.json()) as Entity.Account;
}

/**
 * A credential account also carries the fields Mastodon returns for the
 * signed-in user but megalodon does not type: `indexable` and
 * `hide_collections`. The settings page reads them to seed its toggles.
 */
export interface CredentialAccount extends Entity.Account {
	indexable?: boolean;
	hide_collections?: boolean;
}

/**
 * Fetch the signed-in user's own account via `verify_credentials`, keeping
 * the extra `indexable` / `hide_collections` fields. Uses raw fetch because
 * megalodon's `verifyAccountCredentials` strips the untyped fields.
 */
export async function getCredentialAccount(): Promise<CredentialAccount> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured. Sign in to continue.');
	if (!accessToken) throw new Error('You are not signed in. Sign in to continue.');

	const res = await gateFetch(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/accounts/verify_credentials`,
		{ headers: { Authorization: `Bearer ${accessToken}` } }
	);
	if (!res.ok) {
		throw new Error(`Could not load your account (${res.status}).`);
	}
	return (await res.json()) as CredentialAccount;
}

/** Fetch the signed-in user's posting/reading preferences. */
export async function getPreferences(): Promise<Entity.Preferences> {
	const client = createClient();
	const res = await client.getPreferences();
	return res.data;
}

/**
 * Update posting/reading preferences. Megalodon has no typed
 * `updatePreferences`, so this hits the Mastodon endpoint directly with the
 * same raw-fetch pattern as the other PATCH helpers.
 */
export async function updatePreferences(
	patch: Partial<Entity.Preferences>
): Promise<Entity.Preferences> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured. Sign in to continue.');
	if (!accessToken) throw new Error('You are not signed in. Sign in to continue.');

	const res = await gateFetch(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/preferences`,
		{
			method: 'PATCH',
			priority: 'user',
			headers: {
				Authorization: `Bearer ${accessToken}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(patch)
		}
	);
	if (!res.ok) {
		throw new Error(`Could not save preferences (${res.status}).`);
	}
	return (await res.json()) as Entity.Preferences;
}

/**
 * The server-side push subscription, or `null` when this device has none.
 * Servers answer 404 when there is no subscription: that is not an error.
 */
export async function getPushSubscription(): Promise<Entity.PushSubscription | null> {
	try {
		const client = createClient();
		const res = await client.getPushSubscription();
		return res.data ?? null;
	} catch {
		return null;
	}
}

/**
 * Update the per-type alerts of the existing push subscription. Returns the
 * updated subscription, or `null` when no subscription exists (nothing to
 * update on this device).
 */
export async function updatePushAlerts(
	alerts: Entity.Alerts
): Promise<Entity.PushSubscription | null> {
	const existing = await getPushSubscription();
	if (!existing) return null;
	const client = createClient();
	const res = await client.updatePushSubscription({ alerts });
	return res.data ?? null;
}

/** Remove this device's push subscription so the server stops pushing to it. */
export async function deletePushSubscription(): Promise<void> {
	const client = createClient();
	await client.deletePushSubscription();
}

/** The hashtags the signed-in user has featured on their profile. */
export async function getFeaturedTags(): Promise<Entity.FeaturedTag[]> {
	const client = createClient();
	const res = await client.getFeaturedTags();
	return res.data;
}

/** Feature a hashtag on the profile. Returns the created tag. */
export async function createFeaturedTag(name: string): Promise<Entity.FeaturedTag> {
	const client = createClient();
	const res = await client.createFeaturedTag(name);
	return res.data;
}

/** Remove a featured hashtag by id. */
export async function deleteFeaturedTag(id: string): Promise<void> {
	const client = createClient();
	await client.deleteFeaturedTag(id);
}

// --- Streaming ---

export type { StreamHandle, StreamState, TimelineStreamKind } from './stream';
export { backoffDelay, STREAM_BACKOFF_MS, STREAM_MAX_ATTEMPTS } from './stream';

/**
 * Open the raw megalodon WebSocket matching a timeline kind:
 *
 * - `home` → the user stream (home timeline statuses + notifications)
 * - `public` → the federated public stream
 * - `local` → the local (same-instance) stream
 * - `list` → the per-list stream (requires `listId`)
 *
 * Only the stream hub calls this; components use `openStream`.
 */
function openSocket(kind: TimelineStreamKind, listId?: string): Promise<WebSocketInterface> {
	const client = createClient();
	switch (kind) {
		case 'public':
			return client.publicStreaming();
		case 'local':
			return client.localStreaming();
		case 'list':
			if (!listId) {
				return Promise.reject(new Error('A list id is required to open a list stream.'));
			}
			return client.listStreaming(listId);
		case 'home':
		default:
			return client.userStreaming();
	}
}

const streamHub = new StreamHub(openSocket);

/**
 * Subscribe to the realtime stream matching a timeline kind, returning a
 * `StreamHandle`:
 *
 * - the hub attaches the `error` / `connect` / data handlers itself, so no
 *   caller can leave an `error` listener off (issue #117),
 * - subscribers of the same kind (and list id) share ONE socket, so the Home
 *   timeline and the notifications panel no longer hold two `home` sockets,
 * - repeated failures back off and then give up, and `onStateChange` reports
 *   `connecting` / `open` / `retrying` / `failed` / `closed`,
 * - a failed connection never throws or rejects: streaming is best-effort on
 *   top of the regular REST fetch, and `close()` stops the socket when this
 *   subscriber was the last one.
 */
export function openStream(kind: TimelineStreamKind, listId?: string): StreamHandle {
	return streamHub.subscribe(kind, listId);
}
