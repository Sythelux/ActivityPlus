import { writable } from 'svelte/store';
import type { Entity } from 'megalodon';

/**
 * The last status published through the shared composer: the Topbar Share or
 * the layout's page-less fallback sharebox (see `composerTrigger`).
 *
 * Pages that render their own feed cannot insert that status themselves (the
 * composer belongs to the shell), so they subscribe here and refresh when the
 * post belongs to what they show. The profile's Posts tab filters on the viewed
 * account.
 *
 * `token` changes on every publication, so a page can react once per post even
 * when the same status object is announced again.
 */
export interface SharedPost {
	status: Entity.Status;
	token: number;
}

let token = 0;

export const sharedPost = writable<SharedPost | null>(null);

/** Announce a status published by the shared composer. */
export function announceSharedPost(status: Entity.Status): void {
	token += 1;
	sharedPost.set({ status, token });
}
