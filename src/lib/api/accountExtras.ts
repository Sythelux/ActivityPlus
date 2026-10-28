import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { gateFetch } from './http';

/**
 * Account details megalodon's `Entity.Account` drops or never wraps, read with
 * raw requests for the profile About tab. Every call fails closed:
 * a server without the endpoint, or one that refuses, simply yields nothing,
 * and the card that would have used it is not shown.
 */

/** Fields Mastodon sends on an account that megalodon doesn't type. */
export interface AccountExtras {
	last_status_at?: string | null;
	memorial?: boolean;
	indexable?: boolean;
	roles?: { id?: string; name: string; color?: string }[];
}

export interface AccountFeaturedTag {
	name: string;
	url?: string;
	statuses_count?: number | string;
}

async function getJson<T>(path: string): Promise<T | null> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) return null;
	try {
		const res = await gateFetch(`${mastodonServerUri.replace(/\/+$/, '')}${path}`, {
			priority: 'background',
			headers: {
				Accept: 'application/json',
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
			}
		});
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	}
}

/** The untyped account fields (`last_status_at`, `roles`, `memorial`, `indexable`). */
export async function getAccountExtras(id: string): Promise<AccountExtras | null> {
	return getJson<AccountExtras>(`/api/v1/accounts/${encodeURIComponent(id)}`);
}

/** Hashtags this account features on its profile (Mastodon 3.3+). */
export async function getAccountFeaturedTags(id: string): Promise<AccountFeaturedTag[]> {
	const tags = await getJson<AccountFeaturedTag[]>(`/api/v1/accounts/${encodeURIComponent(id)}/featured_tags`);
	return Array.isArray(tags) ? tags : [];
}

/**
 * Accounts this account recommends on its profile ("endorsements"; Mastodon
 * 4.4+). Older Mastodon, Pleroma, Akkoma and GoToSocial answer 404 or don't
 * implement it, which comes back as an empty list.
 */
export async function getAccountEndorsements(id: string): Promise<Entity.Account[]> {
	const accounts = await getJson<Entity.Account[]>(`/api/v1/accounts/${encodeURIComponent(id)}/endorsements`);
	return Array.isArray(accounts) ? accounts : [];
}
