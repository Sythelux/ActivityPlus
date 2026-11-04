/**
 * Where a phone's search entry points.
 *
 * Below 481px the topbar spends no width on search: its 40px magnifier is a
 * link to `/search`, whose first row is the field. Above 481px the field stays
 * in the bar and keeps opening the panel.
 *
 * The width rule lives here as well as in CSS so the split is asserted by a
 * test instead of implied by a media query nobody reads. `SEARCH_ENTRY_QUERY`
 * is the query string the components hand to `matchMedia`, built from the same
 * number, so the two cannot drift apart silently.
 */
export const SEARCH_ENTRY_MAX_WIDTH = 480;

/** The media query the entry is decided by: phone when it matches. */
export const SEARCH_ENTRY_QUERY = `(max-width: ${SEARCH_ENTRY_MAX_WIDTH}px)`;

/** `page`: the bar's magnifier is a link to `/search`. `field`: the bar owns the field. */
export type SearchEntry = 'page' | 'field';

export function searchEntryFor(width: number): SearchEntry {
	return width <= SEARCH_ENTRY_MAX_WIDTH ? 'page' : 'field';
}
