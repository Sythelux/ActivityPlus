/**
 * The one place a hashtag becomes a URL.
 *
 * Trending rail, selected tag and every in-app hashtag link live on one
 * surface, `/explore/tags/<tag>` (a nested route, so the parent keeps the
 * rail mounted while the selection changes). The old `/tags/<tag>` page is
 * retired with no redirect, so nothing may build that path by hand: call
 * `tagHref`, and read the selection back with `tagFromParam`.
 */

/** Where the merged surface lives; the rail's own index is this path. */
export const TAGS_BASE = '/explore/tags';

/**
 * The tag as the rest of the app names it: no leading `#`, no surrounding
 * whitespace. Case is the caller's to keep (display) or fold (compare).
 */
export function cleanTag(name: string): string {
	return name.trim().replace(/^#+/, '');
}

/**
 * The tag in a URL fragment: `/explore/tags/#fursuit` reaches the router as
 * `/explore/tags` with hash `#fursuit`, because the browser never sends a
 * fragment as part of the path. Null for no fragment or an empty one.
 */
export function tagFromFragment(hash: string | null | undefined): string | null {
	if (!hash) return null;
	let raw = hash;
	try {
		raw = decodeURIComponent(hash);
	} catch {
		// A malformed escape: use the fragment as typed.
	}
	const clean = cleanTag(raw);
	return clean || null;
}

/** `/explore/tags/<tag>`, percent-encoded; a leading `#` is dropped, not encoded. */
export function tagHref(name: string): string {
	const clean = cleanTag(name);
	return clean ? `${TAGS_BASE}/${encodeURIComponent(clean)}` : TAGS_BASE;
}

/**
 * The tag a `[tag]` route param carries, or `null` for none. SvelteKit hands
 * params decoded already; a `#` typed straight into the address bar
 * (`/explore/tags/#fursuit`) arrives as a leading `#` in the param or not at
 * all, so the tolerance lives here.
 */
export function tagFromParam(param: string | undefined | null): string | null {
	const clean = cleanTag(param ?? '');
	return clean === '' ? null : clean;
}
