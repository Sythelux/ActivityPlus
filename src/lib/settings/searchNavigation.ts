/**
 * When a navigation inside the Settings shell ends its search.
 *
 * SvelteKit's `afterNavigate` hands over `from` / `to` as `null` for the first
 * navigation and, while the app is being left, `to` (or its `url`) can be
 * missing too. Reading `.url.pathname` off either threw
 * `Cannot read properties of null (reading 'pathname')` when leaving Settings,
 * so the check lives here, null-safe, and the layout only acts on the answer.
 */
export interface NavigationEnd {
	url?: URL | null;
}

/** True when the move changes category (path) and does not carry a `?q=` of its own. */
export function endsSettingsSearch(from: NavigationEnd | null | undefined, to: NavigationEnd | null | undefined): boolean {
	if (!from?.url || !to?.url) return false;
	if (from.url.pathname === to.url.pathname) return false;
	return !to.url.searchParams.get('q');
}
