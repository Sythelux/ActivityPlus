import { get } from 'svelte/store';
import generator from 'megalodon';
import type { Entity, MegalodonInterface } from 'megalodon';
import { auth } from '$lib/stores/auth';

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
	return generator('mastodon', mastodonServerUri, accessToken);
}

/** Convenience: fetch the authenticated user's home timeline. */
export async function getHomeTimeline(): Promise<Entity.Status[]> {
	const client = createClient();
	const res = await client.getHomeTimeline();
	return res.data;
}