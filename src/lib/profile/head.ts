import { APP_NAME } from '$lib/constants';

/**
 * `<head>` values for profile pages.
 *
 * A profile is served at two URLs: `/accounts/<acct>` and its `/about` alias
 * (deliberate, no redirect). Both render `ProfileAboutPane`, which
 * owns the single `<title>` and the `<link rel="canonical">`; the profile
 * layout sets neither, because a second `<title>` in a parent `svelte:head`
 * is appended rather than replaced and the browser keeps the first one.
 *
 * Kept as pure functions so the rules are testable: `vitest.config.ts` runs
 * Node without jsdom, so no component can be rendered in a spec.
 */

/** Plain page title for a profile tab: `About, Ada Lovelace, Activity+`. */
export function profileTabTitle(
	name: string | null | undefined,
	tab: string
): string {
	const who = name?.trim();
	return who ? `${tab}, ${who}, ${APP_NAME}` : `${tab}, ${APP_NAME}`;
}

/**
 * Path of a profile's canonical URL: the base tab. The `/about` alias resolves
 * here so both URLs are one document to a crawler.
 */
export function profileCanonicalPath(acct: string | null | undefined): string {
	const handle = (acct ?? '').trim().replace(/^@/, '');
	return `/accounts/${encodeURIComponent(handle)}`;
}

/**
 * Absolute canonical URL. Absolute because `rel="canonical"` is ignored when
 * relative, and the alias is reached from other instances.
 */
export function profileCanonicalUrl(
	origin: string,
	acct: string | null | undefined
): string {
	return `${origin.replace(/\/+$/, '')}${profileCanonicalPath(acct)}`;
}
