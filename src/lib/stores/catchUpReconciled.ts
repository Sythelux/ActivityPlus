import { writable, get } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import {
	parseReconciled,
	recordReconciled,
	type ReconciledMap
} from '$lib/catchUp/coverage';

/**
 * When each catch-up scope was last reconciled with Done, per
 * server and account, in localStorage (same key shape as `notificationRead`).
 *
 * A deliberate throwaway: the counting ledger replaces it with a real
 * watermark. Until then Done is a genuine state change instead of a link.
 */
const KEY_PREFIX = 'activityplus.catchUpReconciled.v1:';

const store = writable<ReconciledMap>({});
export const catchUpReconciled = { subscribe: store.subscribe };

function ownerKey(): string | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId ? `${KEY_PREFIX}${server}:${accountId}` : null;
	} catch {
		return null;
	}
}

/** Load this account's map into the store (call when a catch-up opens). */
export function loadCatchUpReconciled(): ReconciledMap {
	const key = ownerKey();
	let map: ReconciledMap = {};
	if (key && typeof localStorage !== 'undefined') {
		try {
			map = parseReconciled(localStorage.getItem(key));
		} catch {
			// Storage blocked: start empty.
		}
	}
	store.set(map);
	return map;
}

/** Done: record that `scope` was reconciled at `at`. Returns the new map. */
export function markReconciled(scope: string, at: number): ReconciledMap {
	const key = ownerKey();
	let base: ReconciledMap = get(store);
	if (key && typeof localStorage !== 'undefined') {
		try {
			base = parseReconciled(localStorage.getItem(key));
		} catch {
			// Fall back to the in-memory map.
		}
	}
	const next = recordReconciled(base, scope, at);
	store.set(next);
	if (key && typeof localStorage !== 'undefined') {
		try {
			localStorage.setItem(key, JSON.stringify(next));
		} catch {
			// Quota or blocked storage: the in-memory state still changed.
		}
	}
	return next;
}
