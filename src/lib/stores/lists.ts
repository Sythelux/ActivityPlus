import { writable } from 'svelte/store';
import type { Entity } from 'megalodon';
import { getLists } from '$lib/api';

/**
 * Shared lists (circles) store.
 *
 * The always-mounted shell (`+layout.svelte`) builds the home menubar from
 * the signed-in user's real lists, while `/lists` needs the same data for its
 * editor. One store means one fetch, and mutations on `/lists` push the new
 * array here so the shell tabs stay in sync.
 *
 * The store starts empty and is only populated in the browser (SSR never
 * authenticates), so the first client render matches the server render.
 */
const store = writable<Entity.List[]>([]);
const { subscribe, set } = store;

let inflight: Promise<Entity.List[]> | null = null;

export const lists = { subscribe };

/** Replace the stored lists (used by the `/lists` page after a mutation). */
export function setLists(next: Entity.List[]): void {
	set(next);
}

/**
 * Fetch the signed-in user's lists. Concurrent calls share one request; pass
 * `force` to start a fresh fetch. On failure the store keeps its previous
 * value and the error propagates to the caller.
 */
export function loadLists(force = false): Promise<Entity.List[]> {
	if (!force && inflight) return inflight;
	const request: Promise<Entity.List[]> = getLists().then((next) => {
		set(next);
		return next;
	});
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
