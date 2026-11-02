/**
 * Recent searches.
 *
 * Stored locally and nothing else: no account sync, no server call. Only an
 * explicit submission becomes a recent search, never every keystroke, or the
 * list would fill with prefixes.
 */
import { writable } from 'svelte/store';

export const RECENT_SEARCHES_KEY = 'searchRecent';
export const MAX_RECENT_SEARCHES = 8;

function readStored(): string[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((entry): entry is string => typeof entry === 'string').slice(0, MAX_RECENT_SEARCHES);
	} catch {
		return [];
	}
}

function writeStored(list: string[]): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
	} catch {
		// ignore quota: the list is a convenience, not data
	}
}

/** Newest first, de-duplicated case-insensitively, capped. */
export function addRecentSearch(list: readonly string[], query: string): string[] {
	const trimmed = query.trim();
	if (!trimmed) return [...list];
	const without = list.filter((entry) => entry.toLowerCase() !== trimmed.toLowerCase());
	return [trimmed, ...without].slice(0, MAX_RECENT_SEARCHES);
}

const store = writable<string[]>(readStored());

/** The recent searches, newest first. */
export const recentSearches = {
	subscribe: store.subscribe,
	remember(query: string): void {
		store.update((list) => {
			const next = addRecentSearch(list, query);
			writeStored(next);
			return next;
		});
	},
	clear(): void {
		writeStored([]);
		store.set([]);
	}
};
