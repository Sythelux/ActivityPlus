/**
 * Where a page's back arrow leads when the page was opened from somewhere
 * specific (`?back=` on the link that opened it).
 *
 * Only an in-app path is accepted: it must start with one `/`, so `//host`,
 * `https://…` and `javascript:` can never ride in on a shared link. Anything
 * else falls back to the page's own parent.
 */
export const BACK_PARAM = 'back';

export function safeBackPath(value: string | null | undefined, fallback: string): string {
	if (!value) return fallback;
	if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
	return value;
}

/** `href` plus `?back=<from>`, keeping any query `href` already has. */
export function withBack(href: string, from: string): string {
	const sep = href.includes('?') ? '&' : '?';
	return `${href}${sep}${BACK_PARAM}=${encodeURIComponent(from)}`;
}
