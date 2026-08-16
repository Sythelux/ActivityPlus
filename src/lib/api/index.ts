import { get } from 'svelte/store';
import generator from 'megalodon';
import type { MegalodonInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';

/**
 * Build a configured megalodon client from the current auth state.
 * Components should use this instead of reaching into megalodon directly.
 */
export function createClient(): MegalodonInterface {
	const { mastodonServerUri, accessToken } = get(auth);
	return generator('mastodon', mastodonServerUri, accessToken || null);
}

/** Convenience: fetch the authenticated user's home timeline. */
export async function getHomeTimeline() {
	const client = createClient();
	const res = await client.getHomeTimeline();
	return res.data;
}