import { get } from 'svelte/store';
import generator from 'megalodon';
import type { Entity, MegalodonInterface, WebSocketInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { parseNotificationMarker, type NotificationMarker } from '$lib/notificationRead';
import { getSNSSync, detectSNS, type SNSType } from './detect';
import { gateFetch, guardAppCall, noteAppError, RateLimitedError } from './http';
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

export interface AppCallOptions {
	/**
	 * Do not feed a failure into the shared breaker. Only for callers that run
	 * their own breaker (discovery) or treat the rejection as an answer (a
	 * capability probe): everywhere else the note is what trips the breaker on a
	 * 429, so leaving it off is the thing that makes a throttled server keep
	 * getting requests.
	 */
	silent?: boolean;
}

/**
 * The one gate every megalodon request goes through.
 *
 * `guardAppCall` / `noteAppError` used to be copy-pasted into each wrapper,
 * which meant a new wrapper could be written without them and nothing noticed:
 * 31 of the builders had drifted that way. This factory is the only place that
 * builds a client for a request, so:
 *
 * - the breaker is checked BEFORE the request (fail fast, no network while a
 *   server is throttled), and
 * - a rejected request feeds the breaker (`noteAppError`), which is the only
 *   way a megalodon 429 becomes visible: the status hides inside the error.
 *
 * `src/lib/api/http.spec.ts` fails when a builder calls `createClient()` on its
 * own, so forgetting the guard is not a silent option any more.
 */
export async function appCall<T>(
	fn: (client: MegalodonInterface) => Promise<T>,
	options: AppCallOptions = {}
): Promise<T> {
	guardAppCall();
	const client = createClient();
	try {
		return await fn(client);
	} catch (e) {
		if (!options.silent) noteAppError(e);
		throw e;
	}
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
export function getHomeTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	return appCall(async (client) => {
		const res = await client.getHomeTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	});
}

/** The last status of each recent direct conversation (megalodon `getConversationTimeline`), newest first. */
export function getDirectConversationStatuses(limit = 40): Promise<Entity.Status[]> {
	return appCall(async (client) => {
		const res = await client.getConversationTimeline({ limit });
		return res.data.map((c) => c.last_status).filter((s): s is Entity.Status => s !== null);
	});
}

/** Convenience: fetch the federated public timeline, newest first. */
export function getPublicTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	return appCall(async (client) => {
		const res = await client.getPublicTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	});
}

/** Convenience: fetch the local (same-instance) timeline, newest first. */
export function getLocalTimeline(page: TimelinePage = {}): Promise<Entity.Status[]> {
	return appCall(async (client) => {
		const res = await client.getLocalTimeline({ limit: TIMELINE_PAGE_SIZE, max_id: page.max_id });
		return res.data;
	});
}

/** Convenience: fetch the authenticated user's notifications, newest first. */
export function getNotifications(): Promise<Entity.Notification[]> {
	return appCall(async (client) => {
		const res = await client.getNotifications({ limit: 40 });
		return res.data;
	});
}

/**
 * The account's notifications read marker: `GET
 * /api/v1/markers?timeline[]=notifications`.
 *
 * This is account state, not view state: another client wrote it, and it is
 * the only way the app can agree with them about what is unread. Every family
 * answers `200` when there is no marker, with `{}` (Mastodon, GoToSocial),
 * `null` or `[]` (Pixelfed); `parseNotificationMarker` normalises all of them
 * to `undefined`. `last_read_id` is a string on the wire and stays one.
 *
 * Resolves `undefined` rather than rejecting on a malformed body: a body we
 * cannot read is the same answer as no marker.
 */
export function getNotificationMarker(): Promise<NotificationMarker | undefined> {
	return appCall(async (client) => {
		const res = await client.getMarkers(['notifications']);
		return parseNotificationMarker(res.data);
	});
}

/**
 * Write the notifications marker (`POST /api/v1/markers`), through `appCall`
 * so the breaker applies like any other request.
 *
 * Only ever called with an id that was checked against a *fresh* read of the
 * server marker (`planMarkerPublish`): Mastodon's `Marker#update!` does not
 * clamp, so an unguarded write from a stale tab regresses every other client.
 *
 * `notifications` goes alone, never bundled with `home`: Pixelfed stores only
 * the first timeline per call, and Pleroma silently drops `home` anyway.
 */
export function saveNotificationMarker(lastReadId: string): Promise<NotificationMarker | undefined> {
	return appCall(async (client) => {
		const res = await client.saveMarkers({ notifications: { last_read_id: lastReadId } });
		return parseNotificationMarker(res.data);
	});
}

/**
 * Delete every notification: `POST /api/v1/notifications/clear`
 * on Mastodon, GoToSocial, Pleroma/Akkoma and Friendica. Irreversible, and it
 * takes follow notifications with them, so the caller confirms first.
 *
 * Two families are not what the endpoint name says, see
 * `clearAllCapability` in `$lib/notificationActions`:
 *
 * - **Pixelfed** does not implement it at all (megalodon raises
 *   `NotImplementedError`), so the action is hidden there rather than shown and
 *   failing.
 * - **Firefish** maps `dismissNotifications` to `mark-all-as-read`, which
 *   deletes nothing. It is reachable only under the "Mark all read" label.
 */
export function clearAllNotificationsOnServer(): Promise<void> {
	return appCall(async (client) => {
		await client.dismissNotifications();
	});
}

/**
 * Resolve a fediverse handle (`acct`, e.g. `user@instance` or `user`) to an
 * `Entity.Account`. Uses megalodon's account search with `resolve: true` so
 * remote handles are looked up across the network. Picks the exact acct match
 * when the search returns several candidates, falling back to the first hit.
 */
export function getAccountByAcct(acct: string): Promise<Entity.Account> {
	const normalized = acct.startsWith('@') ? acct.slice(1) : acct;
	const server = acctServer();
	const cached = readAcctCache(server, normalized);
	if (cached) return Promise.resolve(cached);
	const sns = getDetectedSNS();
	return appCall(async (client) => {
		// GoToSocial has no searchAccount, fall back to lookupAccount
		if (sns === 'gotosocial') {
			try {
				const res = await client.lookupAccount(normalized);
				writeAcctCache(server, normalized, res.data);
				return res.data;
			} catch {
				// try search as last resort (some proxies), failure counting
				// happens once, on the final throw below, not per attempt
			}
		}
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
			if (
				sns === 'gotosocial' ||
				(e instanceof Error && e.message.includes('does not support searchAccount'))
			) {
				const res2 = await client.lookupAccount(normalized);
				writeAcctCache(server, normalized, res2.data);
				return res2.data;
			}
			throw e;
		}
	});
}

/**
 * Live account suggestions for the composer's "To:" field (the 2013 design had a
 * "+Name or email" audience picker). Deliberately NOT `resolve: true` by
 * default: that does a WebFinger round-trip for unknown remote handles,
 * too slow to fire on every keystroke (same "no network burst per
 * keystroke" rule as the Nominatim place search). Pass `resolve: true` only
 * for an explicit action (e.g. the user pressing Enter on a full handle the
 * local search didn't find), never from a live-typing callback.
 */
export function searchAccounts(
	query: string,
	options: { limit?: number; resolve?: boolean } = {}
): Promise<Entity.Account[]> {
	const normalized = query.replace(/^[+@]/, '').trim();
	if (!normalized) return Promise.resolve([]);
	return appCall(async (client) => {
		const res = await client.searchAccount(normalized, {
			resolve: Boolean(options.resolve),
			limit: options.limit ?? 6
		});
		return res.data;
	}).catch(() => []);
}

/**
 * Fetch an account's own statuses (its posts), newest first.
 * `onlyMedia` backs the profile Photos/Videos tabs (`only_media=true`);
 * `maxId` pages older results (Load more).
 */
export function getAccountStatuses(
	accountId: string,
	options: { onlyMedia?: boolean; maxId?: string; limit?: number } = {}
): Promise<Entity.Status[]> {
	return appCall(async (client) => {
		const res = await client.getAccountStatuses(accountId, {
			exclude_replies: false,
			limit: options.limit ?? 40,
			only_media: Boolean(options.onlyMedia),
			max_id: options.maxId
		});
		return res.data;
	});
}

/** Fetch a single account by id (used to resolve muted-user entries on the settings page). */
export function getAccount(id: string): Promise<Entity.Account> {
	return appCall(async (client) => (await client.getAccount(id)).data);
}

/**
 * How many ids one `GET /api/v1/accounts?id[]=…` may carry. Mastodon does not
 * document a hard cap; 40 is the page size the rest of this module asks for,
 * so a batch costs the same as one timeline page.
 */
const ACCOUNT_BATCH_SIZE = 40;

/**
 * Ids resolved one-by-one when the server has no batch endpoint.
 * Sequential, and capped: this path is the rate-limit risk the batch exists to
 * remove, so it must never fan out over a whole list.
 */
const ACCOUNT_SINGLE_FALLBACK_CAP = 20;

/**
 * Resolve several accounts by id in one request per 40.
 *
 * The muted-accounts view used to call `getAccount()` per id: 40 muted people
 * was 40 requests against the user's own server the moment Settings opened,
 * outside any queue. Mastodon answers `GET /api/v1/accounts?id[]=…` with the
 * account records ("view information about multiple profiles"), which
 * megalodon (10.3.0) does not wrap, so this is a `gateFetch` call: queued,
 * deduped, breaker-checked like every other raw request.
 *
 * Every supported server that lacks that endpoint (Pleroma and GoToSocial keep
 * only `/accounts/:id`) falls back to the single-account call, sequentially and
 * capped at `ACCOUNT_SINGLE_FALLBACK_CAP`; the rest come back `null` and the
 * caller renders the id it already has. A 429 never falls back: the breaker is
 * open, so the answer is "not now", not "try 40 more".
 *
 * Order follows `ids` exactly, duplicates included (the caller zips the result
 * against its own list); unknown ids yield `null`; empty in, empty out.
 */
export async function getAccounts(ids: string[]): Promise<(Entity.Account | null)[]> {
	const order = ids.filter(Boolean);
	const clean = [...new Set(order)];
	if (clean.length === 0) return [];
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri || !accessToken) return order.map(() => null);
	const base = mastodonServerUri.replace(/\/+$/, '');
	const byId = new Map<string, Entity.Account>();
	let batchSupported = true;

	const chunks: string[][] = [];
	for (let i = 0; i < clean.length; i += ACCOUNT_BATCH_SIZE) {
		chunks.push(clean.slice(i, i + ACCOUNT_BATCH_SIZE));
	}

	for (const chunk of chunks) {
		const url = new URL(`${base}/api/v1/accounts`);
		for (const id of chunk) url.searchParams.append('id[]', id);
		try {
			const res = await gateFetch(url.toString(), {
				headers: { Authorization: `Bearer ${accessToken}` }
			});
			if (!res.ok) {
				// 404/400/422/501 → no such endpoint or no usable `id[]` there.
				batchSupported = false;
				break;
			}
			const data = (await res.json()) as Entity.Account[] | null;
			for (const account of Array.isArray(data) ? data : []) byId.set(account.id, account);
		} catch (e) {
			if (e instanceof RateLimitedError) return order.map((id) => byId.get(id) ?? null);
			batchSupported = false;
			break;
		}
	}

	if (batchSupported) return order.map((id) => byId.get(id) ?? null);

	const missing = clean.filter((id) => !byId.has(id)).slice(0, ACCOUNT_SINGLE_FALLBACK_CAP);
	for (const id of missing) {
		try {
			byId.set(id, await getAccount(id));
		} catch {
			// unresolved, the caller shows the id
		}
	}
	return order.map((id) => byId.get(id) ?? null);
}

/** Fetch a single status by id (the status detail page entry point). */
export function getStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.getStatus(id)).data);
}

/**
 * Fetch a status's thread context: `ancestors` (older replies leading up to
 * the status) and `descendants` (replies to it, newest-first from the API).
 */
export function getStatusContext(id: string): Promise<Entity.Context> {
	return appCall(async (client) => (await client.getStatusContext(id)).data);
}

/**
 * Resolve a remote status by its public URL/URI through the home server's
 * search (`resolve: true` fetches and caches a local copy if it doesn't have
 * one yet). Used by the event detail page to find the home
 * server's copy of an event status from the `uri` in its own route param, a
 * page reload has no in-memory `Entity.Status` to read from the timeline.
 * `null` when nothing resolves (private, deleted, or an unreachable origin).
 */
export function resolveStatusByUrl(url: string): Promise<Entity.Status | null> {
	return appCall(async (client) => {
		const res = await client.search(url, { type: 'statuses', resolve: true, limit: 1 });
		return res.data.statuses[0] ?? null;
	}).catch(() => null);
}

/** Boost (reblog) a status. Returns the updated status. */
export function reblogStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.reblogStatus(id)).data);
}

/** Undo a boost (reblog). Returns the updated status. */
export function unreblogStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.unreblogStatus(id)).data);
}

/**
 * Who boosted a status, one page of accounts.
 *
 * Megalodon's `getStatusRebloggedBy` takes no options and hardcodes the path,
 * so this asks the endpoint directly, through the same gate as every other
 * builder: `appCall` refuses while the breaker is open and feeds a
 * rejection back into it, `gateFetch` does the HTTP (queue, dedupe, budget
 * headers). `background` priority, because a feed of boosts is the first thing
 * that should be shed when a server's budget runs low.
 *
 * `[]` is not "nobody boosted this": Mastodon filters out accounts the reader
 * blocks, mutes or that are suspended, Akkoma/Pleroma answer an unimplemented
 * endpoint with an empty 200, and GoToSocial ignores `limit`. Callers render
 * the faces they have and never a count.
 *
 * A rate-limited or failed request also resolves `[]`: the booster pile is a
 * nicety on top of the timeline, and the timeline already named the boosters it
 * saw. The next card for the same post does not ask again in this session.
 */
export async function getStatusRebloggedBy(
	statusId: string,
	limit = 40
): Promise<Entity.Account[]> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri || !accessToken) return [];
	const base = mastodonServerUri.replace(/\/+$/, '');
	const url = new URL(`${base}/api/v1/statuses/${encodeURIComponent(statusId)}/reblogged_by`);
	url.searchParams.set('limit', String(limit));
	return appCall(async () => {
		const res = await gateFetch(url.toString(), {
			priority: 'background',
			headers: { Authorization: `Bearer ${accessToken}` }
		});
		if (!res.ok) return [];
		const data: unknown = await res.json();
		return Array.isArray(data) ? (data as Entity.Account[]) : [];
	}).catch(() => []);
}

/** Favourite a status. Returns the updated status. */
export function favouriteStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.favouriteStatus(id)).data);
}

/** Undo a favourite. Returns the updated status. */
export function unfavouriteStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.unfavouriteStatus(id)).data);
}

/** Bookmark a status (`POST /api/v1/statuses/:id/bookmark`). Returns the updated status. */
export function bookmarkStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.bookmarkStatus(id)).data);
}

/** Remove a bookmark. Returns the updated status. */
export function unbookmarkStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.unbookmarkStatus(id)).data);
}

/** Delete a status (own posts only). */
export function deleteStatus(id: string): Promise<void> {
	return appCall(async (client) => {
		await client.deleteStatus(id);
	});
}

/** Mute a status so its notifications stop (`POST /api/v1/statuses/:id/mute`). */
export function muteStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.muteStatus(id)).data);
}

/** Undo a status mute (`POST /api/v1/statuses/:id/unmute`). */
export function unmuteStatus(id: string): Promise<Entity.Status> {
	return appCall(async (client) => (await client.unmuteStatus(id)).data);
}

/** Block an account (`POST /api/v1/accounts/:id/block`). */
export function blockAccount(id: string): Promise<Entity.Relationship> {
	return appCall(async (client) => (await client.blockAccount(id)).data);
}

/**
 * Publish a new status (toot) as the signed-in user.
 * Ported from the old `postStatus` Vuex action (src.bak/store/actions.ts),
 * the compose dialog calls this with the drafted text + visibility.
 */
export function postStatus(params: {
	status: string;
	visibility: Entity.StatusVisibility;
	spoiler_text?: string;
	sensitive?: boolean;
	media_ids?: string[];
	in_reply_to_id?: string;
}): Promise<Entity.Status> {
	return appCall(async (client) => {
		const res = await client.postStatus(params.status, {
			visibility: params.visibility,
			spoiler_text: params.spoiler_text,
			sensitive: params.sensitive,
			media_ids: params.media_ids,
			in_reply_to_id: params.in_reply_to_id
		});
		return res.data as Entity.Status;
	});
}

/** Fetch the relationship between the signed-in user and an account. */
export function getRelationship(accountId: string): Promise<Entity.Relationship> {
	return appCall(async (client) => (await client.getRelationship(accountId)).data);
}

/**
 * Batch per-item relationship lookups (architecture §4): one
 * `GET /api/v1/accounts/relationships?id[]=…` instead of N `getRelationship`
 * calls for account pages, group tiles and popovers. Order follows `ids`
 * (unknown ids yield `null`); empty in, empty out: never throws for empty.
 */
export function getRelationships(ids: string[]): Promise<(Entity.Relationship | null)[]> {
	const clean = [...new Set(ids.filter(Boolean))];
	if (clean.length === 0) return Promise.resolve([]);
	return appCall(async (client) => {
		const res = await client.getRelationships(clean);
		const byId = new Map((res.data ?? []).map((r) => [r.id, r]));
		return clean.map((id) => byId.get(id) ?? null);
	});
}

/** Follow an account. Returns the updated relationship. */
export function followAccount(accountId: string): Promise<Entity.Relationship> {
	return appCall(async (client) => (await client.followAccount(accountId)).data);
}

/** Unfollow an account. Returns the updated relationship. */
export function unfollowAccount(accountId: string): Promise<Entity.Relationship> {
	return appCall(async (client) => (await client.unfollowAccount(accountId)).data);
}

// --- Lists ---

function isNotImplemented(e: unknown): boolean {
	return e instanceof Error && /does not support|NotImplemented/i.test(e.message);
}

/** Fetch all of the authenticated user's lists. */
export function getLists(): Promise<Entity.List[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') return Promise.resolve([]);
	return appCall(async (client) => (await client.getLists()).data).catch((e) => {
		if (isNotImplemented(e)) return [];
		throw e;
	});
}

/** Fetch a single list by id. */
export function getList(id: string): Promise<Entity.List> {
	return appCall(async (client) => (await client.getList(id)).data);
}

/** Create a new list with the given title. Returns the created list. */
export function createList(title: string): Promise<Entity.List> {
	return appCall(async (client) => (await client.createList(title)).data);
}

/** Rename a list. Returns the updated list. */
export function updateList(id: string, title: string): Promise<Entity.List> {
	return appCall(async (client) => (await client.updateList(id, title)).data);
}

/** Delete a list by id. */
export function deleteList(id: string): Promise<void> {
	return appCall(async (client) => {
		await client.deleteList(id);
	});
}

/** Fetch the accounts (members) in a list. */
export function getAccountsInList(id: string): Promise<Entity.Account[]> {
	return appCall(async (client) => (await client.getAccountsInList(id, { limit: 200 })).data);
}

/** Add an account to a list by id. */
export function addAccountToList(listId: string, accountId: string): Promise<void> {
	return appCall(async (client) => {
		await client.addAccountsToList(listId, [accountId]);
	});
}

/**
 * Add several accounts to a list in one request: the list editor's
 * drag-and-drop drops a whole selection at once. Mastodon only accepts
 * accounts the user already follows.
 */
export function addAccountsToList(listId: string, accountIds: string[]): Promise<void> {
	if (accountIds.length === 0) return Promise.resolve();
	return appCall(async (client) => {
		await client.addAccountsToList(listId, accountIds);
	});
}

/** Remove an account from a list by id. */
export function removeAccountFromList(listId: string, accountId: string): Promise<void> {
	return appCall(async (client) => {
		await client.deleteAccountsFromList(listId, [accountId]);
	});
}

/** The lists of the signed-in user that contain the given account. */
export function getAccountLists(accountId: string): Promise<Entity.List[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') return Promise.resolve([]);
	return appCall(async (client) => (await client.getAccountLists(accountId)).data).catch((e) => {
		if (isNotImplemented(e)) return [];
		throw e;
	});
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
export function getFollowing(
	accountId: string,
	arg: number | GetFollowingOptions = {}
): Promise<Entity.Account[] | FollowingPage> {
	const options: GetFollowingOptions = typeof arg === 'number' ? { limit: arg } : arg;
	return appCall(async (client) => {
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
	});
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
 * One page of an account's following or followers list. The
 * cursor comes from the `Link` header: these lists page by relationship id,
 * not by account id, so the last account's id is the wrong cursor. Throws on a refused request so the caller can tell
 * "hidden" from "empty".
 */
export function getPeoplePage(
	accountId: string,
	kind: 'following' | 'followers',
	maxId?: string
): Promise<PeoplePage> {
	return appCall(async (client) => {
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
	});
}

export function getFollowers(accountId: string, limit = 80): Promise<Entity.Account[]> {
	return appCall(async (client) => (await client.getAccountFollowers(accountId, { limit })).data);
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
export function uploadMedia(file: File): Promise<{ id: string }> {
	return appCall(async (client) => {
		const res = await client.uploadMedia(file);
		return { id: res.data.id };
	});
}

/** Fetch a list's (circle's) timeline, newest first. */
export function getListTimeline(listId: string, page: TimelinePage = {}): Promise<Entity.Status[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') return Promise.reject(new Error('Lists are not supported on Pixelfed.'));
	return appCall(async (client) => {
		const res = await client.getListTimeline(listId, {
			limit: TIMELINE_PAGE_SIZE,
			max_id: page.max_id
		});
		return res.data;
	}).catch((e) => {
		if (isNotImplemented(e)) throw new Error('Lists are not supported on this server.');
		throw e;
	});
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
export function getPreferences(): Promise<Entity.Preferences> {
	return appCall(async (client) => (await client.getPreferences()).data);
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
export function getPushSubscription(): Promise<Entity.PushSubscription | null> {
	return appCall(async (client) => (await client.getPushSubscription()).data ?? null).catch(() => null);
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
	return appCall(async (client) => (await client.updatePushSubscription({ alerts })).data ?? null);
}

/** Remove this device's push subscription so the server stops pushing to it. */
export function deletePushSubscription(): Promise<void> {
	return appCall(async (client) => {
		await client.deletePushSubscription();
	});
}

/** The hashtags the signed-in user has featured on their profile. */
export function getFeaturedTags(): Promise<Entity.FeaturedTag[]> {
	return appCall(async (client) => (await client.getFeaturedTags()).data);
}

/** Feature a hashtag on the profile. Returns the created tag. */
export function createFeaturedTag(name: string): Promise<Entity.FeaturedTag> {
	return appCall(async (client) => (await client.createFeaturedTag(name)).data);
}

/** Remove a featured hashtag by id. */
export function deleteFeaturedTag(id: string): Promise<void> {
	return appCall(async (client) => {
		await client.deleteFeaturedTag(id);
	});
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
 *
 * Deliberately outside `appCall`: a socket is not a request, so
 * the request breaker has nothing to say about it. It is on the allowlist in
 * `src/lib/api/http.spec.ts` along with `createClient` / `createClientAsync`.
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
 *   caller can leave an `error` listener off,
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
