/**
 * The `/search` page's query in the URL.
 *
 * The page's state is the URL: `?q=` is what a bookmark, a share and the back
 * button all carry. Four things follow from that and are pure here, so a test
 * can hold them rather than a screenshot: what the field holds on arrival,
 * where a submission navigates, where a programmatic prefill lands, and
 * whether the page takes focus.
 */

export const SEARCH_QUERY_PARAM = 'q';

/** The `?q=` value, decoded and trimmed; `''` when absent or blank. */
export function readSearchQuery(params: URLSearchParams): string {
	return (params.get(SEARCH_QUERY_PARAM) ?? '').trim();
}

/**
 * Where submitting `query` goes.
 *
 * An empty query goes to the bare page: it is the entry, not a search for
 * nothing. A new query is a new search, so the previous scope (`kind`) and page
 * number are dropped with it instead of narrow-boarding the new query into the
 * old one's tab.
 */
export function searchHref(query: string): string {
	const trimmed = query.trim();
	if (!trimmed) return '/search';
	return `/search?${SEARCH_QUERY_PARAM}=${encodeURIComponent(trimmed)}`;
}

/**
 * Where a programmatic prefill lands.
 *
 * `searchHref` carries what a person typed and then submitted, so it trims.
 * This one carries a prefix the app composed, the Places page opens search
 * with `!place `, and that trailing space is part of the intent: it is where
 * the caret goes so the place name can be typed after the sigil. Trimming it
 * here would land a phone on `!place` and glue its next keystroke to the sigil.
 */
export function searchPrefillHref(prefill: string): string {
	if (!prefill) return '/search';
	return `/search?${SEARCH_QUERY_PARAM}=${encodeURIComponent(prefill)}`;
}

/**
 * Does the page take focus on arrival?
 *
 * The phone's magnifier links to the bare page, which is the entry: it arrives
 * ready to type, caret in the field. A URL that already carries a query is a
 * result someone asked for, a shared link, or the back button, and raising
 * the keyboard there fights the page they came back to read.
 */
export function focusesOnArrival(params: URLSearchParams): boolean {
	return readSearchQuery(params) === '';
}
