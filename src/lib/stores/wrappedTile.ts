import { get, writable } from 'svelte/store';
import { auth } from '$lib/stores/auth';

/**
 * Whether the home "Your Wrapped" tile was dismissed.
 *
 * One local flag per server + account + year, cloned from `catchUpTiles.ts`:
 * a new season is a new tile, so last year's dismissal never mutes this year's.
 * Settings > Timeline restores it. The season year is passed in by the caller
 * (the tile knows it); this store only remembers the choice.
 */
export const WRAPPED_DISMISSED_KEY = 'activityWrappedTileDismissed';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The storage key for one owner and season; unscoped by owner while signed out. */
export function wrappedDismissedKey(
	server: string | null | undefined,
	accountId: string | null | undefined,
	year: number
): string {
	const host = (server ?? '').replace(/\/+$/, '');
	return host && accountId ? `${WRAPPED_DISMISSED_KEY}:${host}:${accountId}:${year}` : `${WRAPPED_DISMISSED_KEY}:${year}`;
}

function storage(): Store | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

export function readWrappedDismissed(key: string, store: Store | null = storage()): boolean {
	try {
		return store?.getItem(key) === '1';
	} catch {
		return false;
	}
}

export function writeWrappedDismissed(key: string, dismissed: boolean, store: Store | null = storage()): void {
	try {
		if (dismissed) store?.setItem(key, '1');
		else store?.removeItem(key);
	} catch {
		// Storage blocked: the choice lasts for this visit only.
	}
}

function currentKey(year: number | null): string | null {
	if (year === null) return null;
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		return wrappedDismissedKey(mastodonServerUri, currentUserAccount?.id, year);
	} catch {
		return `${WRAPPED_DISMISSED_KEY}:${year}`;
	}
}

let season: number | null = null;
let lastKey: string | null = null;
const store = writable<boolean>(false);

/** Reactive flag for the signed-in account and the season last passed to `followSeason`. */
export const wrappedDismissed = { subscribe: store.subscribe };

/** Point the store at a season (or `null` for none) and re-read its flag. */
export function followSeason(year: number | null): void {
	season = year;
	const key = currentKey(year);
	lastKey = key;
	store.set(key ? readWrappedDismissed(key) : false);
}

/** Dismiss this season's tile. */
export function dismissWrapped(): void {
	const key = currentKey(season);
	if (!key) return;
	writeWrappedDismissed(key, true);
	store.set(true);
}

/** Bring this season's tile back (Settings "show again"). */
export function restoreWrapped(): void {
	const key = currentKey(season);
	if (!key) return;
	writeWrappedDismissed(key, false);
	store.set(false);
}

// Follow the owner: an account switch re-reads its own flag, no reload needed.
lastKey = currentKey(season);
try {
	auth.subscribe(() => {
		const key = currentKey(season);
		if (key === lastKey) return;
		lastKey = key;
		store.set(key ? readWrappedDismissed(key) : false);
	});
} catch {
	// store unavailable (SSR / test): skip
}
