/**
 * The global search surface's state.
 *
 * The box lives in the Topbar, but other surfaces need to open it with a query
 * prefilled: the Places page's "search here" link, the waffle's Help
 * entry and the results page. One small store keeps that from becoming a
 * cross-component event bus or a pile of props.
 *
 * `focusToken` increments on every programmatic open, so the box can focus the
 * field each time even when `query` did not change (clicking the same link
 * twice must focus twice).
 */
import { writable } from 'svelte/store';

export interface SearchSurfaceState {
	/** Is the panel open? Also true when another surface asked for the box. */
	open: boolean;
	/** The field's value. */
	query: string;
	/** Bumped on every programmatic open, to request focus. */
	focusToken: number;
}

const state = writable<SearchSurfaceState>({ open: false, query: '', focusToken: 0 });

export const searchSurface = {
	subscribe: state.subscribe,
	/** Open the panel, optionally replacing the field's value, and focus it. */
	open(query = ''): void {
		state.update((current) => ({
			open: true,
			query,
			focusToken: current.focusToken + 1
		}));
	},
	close(): void {
		state.update((current) => ({ ...current, open: false }));
	},
	/** Reflect what the user typed (the box owns the input, the store mirrors it). */
	setQuery(query: string): void {
		state.update((current) => (current.query === query ? current : { ...current, query }));
	}
};
