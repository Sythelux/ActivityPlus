import { get, writable } from 'svelte/store';
import { auth } from '$lib/stores/auth';

/**
 * Whether the "Across all your lists" tile was dismissed.
 *
 * Permanent and local: one localStorage flag per server + account (same owner
 * shape as `stores/catchUpWindow.ts` and the middle step), so it survives
 * reload and never leaks between accounts. Settings > Catch up restores it.
 */
export const ACROSS_DISMISSED_KEY = 'activityCatchUpAcrossDismissed';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The storage key for one owner; the unscoped key while signed out. */
export function acrossDismissedKey(server: string | null | undefined, accountId: string | null | undefined): string {
	const host = (server ?? '').replace(/\/+$/, '');
	return host && accountId ? `${ACROSS_DISMISSED_KEY}:${host}:${accountId}` : ACROSS_DISMISSED_KEY;
}

function storage(): Store | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

export function readAcrossDismissed(key: string, store: Store | null = storage()): boolean {
	try {
		return store?.getItem(key) === '1';
	} catch {
		return false;
	}
}

export function writeAcrossDismissed(key: string, dismissed: boolean, store: Store | null = storage()): void {
	try {
		if (dismissed) store?.setItem(key, '1');
		else store?.removeItem(key);
	} catch {
		// Storage blocked: the choice lasts for this visit only.
	}
}

function currentKey(): string {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		return acrossDismissedKey(mastodonServerUri, currentUserAccount?.id);
	} catch {
		return ACROSS_DISMISSED_KEY;
	}
}

const store = writable<boolean>(readAcrossDismissed(currentKey()));

/** Reactive flag for the signed-in account. */
export const acrossDismissed = { subscribe: store.subscribe };

/** Dismiss the tile for good. */
export function dismissAcross(): void {
	writeAcrossDismissed(currentKey(), true);
	store.set(true);
}

/** Bring the tile back (Settings "show again"). */
export function restoreAcross(): void {
	writeAcrossDismissed(currentKey(), false);
	store.set(false);
}

// Follow the owner: an account switch re-reads its own flag, no reload needed.
let lastKey = currentKey();
try {
	auth.subscribe(() => {
		const key = currentKey();
		if (key === lastKey) return;
		lastKey = key;
		store.set(readAcrossDismissed(key));
	});
} catch {
	// store unavailable (SSR / test): skip
}
