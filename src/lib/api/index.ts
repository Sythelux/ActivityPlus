import { get } from 'svelte/store';
import generator from 'megalodon';
import type { Entity, MegalodonInterface, WebSocketInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { getSNSSync, detectSNS, type SNSType } from './detect';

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

/** Convenience: fetch the authenticated user's home timeline. */
export async function getHomeTimeline(): Promise<Entity.Status[]> {
	const client = createClient();
	const res = await client.getHomeTimeline();
	return res.data;
}

/** Convenience: fetch the federated public timeline, newest first. */
export async function getPublicTimeline(): Promise<Entity.Status[]> {
	const client = createClient();
	const res = await client.getPublicTimeline({ limit: 40 });
	return res.data;
}

/** Convenience: fetch the local (same-instance) timeline, newest first. */
export async function getLocalTimeline(): Promise<Entity.Status[]> {
	const client = createClient();
	const res = await client.getLocalTimeline({ limit: 40 });
	return res.data;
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
	// GoToSocial has no searchAccount, fall back to lookupAccount
	const sns = getDetectedSNS();
	if (sns === 'gotosocial') {
		try {
			const client = createClient();
			const res = await client.lookupAccount(normalized);
			return res.data;
		} catch {
			// try search as last resort (some proxies)
		}
	}
	const client = createClient();
	try {
		const res = await client.searchAccount(normalized, { resolve: true, limit: 10 });
		const matches = res.data;
		if (!matches || matches.length === 0) throw new Error(`Account @${normalized} was not found.`);
		const exact = matches.find((a) => a.acct.toLowerCase() === normalized.toLowerCase());
		return exact ?? matches[0];
	} catch (e) {
		// GTS fallback: lookupAccount
		if (sns === 'gotosocial' || (e instanceof Error && e.message.includes('does not support searchAccount'))) {
			const res2 = await createClient().lookupAccount(normalized);
			return res2.data;
		}
		throw e;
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
	const client = createClient();
	const res = await client.getAccountStatuses(accountId, {
		exclude_replies: false,
		limit: options.limit ?? 40,
		only_media: Boolean(options.onlyMedia),
		max_id: options.maxId
	});
	return res.data;
}

/** Fetch a single account by id (used to resolve muted-user entries on the settings page). */
export async function getAccount(id: string): Promise<Entity.Account> {
	const client = createClient();
	const res = await client.getAccount(id);
	return res.data;
}

/** Fetch a single status by id (the status detail page entry point). */
export async function getStatus(id: string): Promise<Entity.Status> {
	const client = createClient();
	const res = await client.getStatus(id);
	return res.data;
}

/**
 * Fetch a status's thread context: `ancestors` (older replies leading up to
 * the status) and `descendants` (replies to it, newest-first from the API).
 */
export async function getStatusContext(id: string): Promise<Entity.Context> {
	const client = createClient();
	const res = await client.getStatusContext(id);
	return res.data;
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
	const client = createClient();
	try {
		const res = await client.getLists();
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) return [];
		throw e;
	}
}

/** Fetch a single list by id. */
export async function getList(id: string): Promise<Entity.List> {
	const client = createClient();
	const res = await client.getList(id);
	return res.data;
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
	const client = createClient();
	const res = await client.getAccountsInList(id, { limit: 200 });
	return res.data;
}

/** Add an account to a list by id. */
export async function addAccountToList(listId: string, accountId: string): Promise<void> {
	const client = createClient();
	await client.addAccountsToList(listId, [accountId]);
}

/**
 * Add several accounts to a list in one request, the list editor's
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
	const client = createClient();
	try {
		const res = await client.getAccountLists(accountId);
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) return [];
		throw e;
	}
}

/** Accounts the given account follows (first page). */
export async function getFollowing(accountId: string, limit = 80): Promise<Entity.Account[]> {
	const client = createClient();
	const res = await client.getAccountFollowing(accountId, { limit });
	return res.data;
}

/**
 * Accounts following the given account (first page). Remote servers
 * frequently hide this list (403), callers treat it as best-effort.
 */
export async function getFollowers(accountId: string, limit = 80): Promise<Entity.Account[]> {
	const client = createClient();
	const res = await client.getAccountFollowers(accountId, { limit });
	return res.data;
}

/**
 * Accounts the signed-in user follows that also follow the given account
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
	const res = await fetch(url, {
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

	const res = await fetch(
		`${mastodonServerUri.replace(/\/$/, '')}/api/v1/accounts/update_credentials`,
		{
			method: 'PATCH',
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
 * AsyncAttachment (still processing), its id is already valid for posting.
 */
export async function uploadMedia(file: File): Promise<{ id: string }> {
	const client = createClient();
	const res = await client.uploadMedia(file);
	return { id: res.data.id };
}

/** Fetch a list's timeline, newest first. */
export async function getListTimeline(listId: string): Promise<Entity.Status[]> {
	const sns = getDetectedSNS();
	if (sns === 'pixelfed') throw new Error('Lists are not supported on Pixelfed.');
	const client = createClient();
	try {
		const res = await client.getListTimeline(listId, { limit: 40 });
		return res.data;
	} catch (e) {
		if (isNotImplemented(e)) throw new Error('Lists are not supported on this server.');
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