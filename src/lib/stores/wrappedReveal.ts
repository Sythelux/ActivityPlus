import { get } from 'svelte/store';
import { auth } from '$lib/stores/auth';

/**
 * Whether the archetype on the Wrapped page was revealed.
 *
 * One local flag per server + account + year, the same shape as
 * `wrappedTile.ts`: a new year is a new reveal. The server does not say
 * whether you opened the card (marking a report read only means you opened
 * the page), so the choice is remembered here.
 */
export const WRAPPED_REVEALED_KEY = 'activityWrappedRevealed';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The storage key for one owner and year; unscoped by owner while signed out. */
export function wrappedRevealKey(
	server: string | null | undefined,
	accountId: string | null | undefined,
	year: number
): string {
	const host = (server ?? '').replace(/\/+$/, '');
	return host && accountId ? `${WRAPPED_REVEALED_KEY}:${host}:${accountId}:${year}` : `${WRAPPED_REVEALED_KEY}:${year}`;
}

function storage(): Store | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

function currentKey(accountId: string | null | undefined, year: number): string {
	try {
		return wrappedRevealKey(get(auth).mastodonServerUri, accountId, year);
	} catch {
		return `${WRAPPED_REVEALED_KEY}:${year}`;
	}
}

export function readWrappedRevealed(accountId: string | null | undefined, year: number, store: Store | null = storage()): boolean {
	try {
		return store?.getItem(currentKey(accountId, year)) === '1';
	} catch {
		return false;
	}
}

export function writeWrappedRevealed(accountId: string | null | undefined, year: number, store: Store | null = storage()): void {
	try {
		store?.setItem(currentKey(accountId, year), '1');
	} catch {
		// Storage blocked: the reveal lasts for this visit only.
	}
}
