import { get } from 'svelte/store';
import generator from 'megalodon';
import type { Entity, MegalodonInterface, WebSocketInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getSNSSync, detectSNS, type SNSType } from './detect';
import { guardAppCall, noteAppError } from './http';
import { readAcctCache, writeAcctCache, clearAcctCache } from './acctCache';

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

/** Fetch an account's own statuses (its posts), newest first. */
export async function getAccountStatuses(accountId: string): Promise<Entity.Status[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getAccountStatuses(accountId, { exclude_replies: false, limit: 40 });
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
 * Ported from the old `postStatus` Vuex action (src.bak/store/actions.ts)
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
 * (unknown ids yield `null`); empty in, empty out, never throws for empty.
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

// --- Lists (circles) ---

function isNotImplemented(e: unknown): boolean {
	return e instanceof Error && /does not support|NotImplemented/i.test(e.message);
}

/** Fetch all of the authenticated user's lists (circles). */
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

/** Fetch a single list (circle) by id. */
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

/** Create a new list (circle) with the given title. Returns the created list. */
export async function createList(title: string): Promise<Entity.List> {
	const client = createClient();
	const res = await client.createList(title);
	return res.data;
}

/** Rename a list (circle). Returns the updated list. */
export async function updateList(id: string, title: string): Promise<Entity.List> {
	const client = createClient();
	const res = await client.updateList(id, title);
	return res.data;
}

/** Delete a list (circle) by id. */
export async function deleteList(id: string): Promise<void> {
	const client = createClient();
	await client.deleteList(id);
}

/** Fetch the accounts (members) in a list (circle). */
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

/** Add an account to a list (circle) by id. */
export async function addAccountToList(listId: string, accountId: string): Promise<void> {
	const client = createClient();
	await client.addAccountsToList(listId, [accountId]);
}

/**
 * Add several accounts to a list (circle) in one request, the circle editor's
 * drag-and-drop drops a whole selection at once. Mastodon only accepts
 * accounts the user already follows.
 */
export async function addAccountsToList(listId: string, accountIds: string[]): Promise<void> {
	if (accountIds.length === 0) return;
	const client = createClient();
	await client.addAccountsToList(listId, accountIds);
}

/** Remove an account from a list (circle) by id. */
export async function removeAccountFromList(listId: string, accountId: string): Promise<void> {
	const client = createClient();
	await client.deleteAccountsFromList(listId, [accountId]);
}

/** The lists (circles) of the signed-in user that contain the given account. */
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

/** Accounts the given account follows (first page, up to 80). */
export async function getFollowing(accountId: string): Promise<Entity.Account[]> {
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.getAccountFollowing(accountId, { limit: 80 });
		return res.data;
	} catch (e) {
		noteAppError(e);
		throw e;
	}
}

/**
 * Upload a photo/video for a new status. Returns the attachment whose `id`
 * goes into `postStatus({ media_ids })`. Large files may come back as an
 * AsyncAttachment (still processing), its id is already valid for posting.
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

// --- Streaming ---

/** The timeline kinds a realtime streaming socket can be opened for. */
export type TimelineStreamKind = 'home' | 'public' | 'local' | 'list';

/**
 * Open the megalodon WebSocket stream matching a timeline kind:
 *
 * - `home` → the user stream (home timeline statuses + notifications)
 * - `public` → the federated public stream
 * - `local` → the local (same-instance) stream
 * - `list` → the per-list stream (requires `listId`)
 *
 * The returned socket is NOT started yet: attach your event handlers first
 * (`update` → `Entity.Status`, `delete` → status id string, `notification`
 * → `Entity.Notification`) and then call `start()`. Call `stop()` when the
 * socket is no longer needed. The promise rejects on failure (not signed
 * in, network…), callers treat streaming as best-effort on top of the
 * regular REST fetch.
 */
export function openStream(kind: TimelineStreamKind, listId?: string): Promise<WebSocketInterface> {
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