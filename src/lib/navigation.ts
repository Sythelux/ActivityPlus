/**
 * Shared path classification for the shell's two bars.
 *
 * The Topbar (destination) and the root layout (menubar tab set) both have to
 * answer "is this the home timeline?". They used to answer it separately, and
 * diverged: the layout counted `/`, `/local`, `/public` and `/lists*` as home
 * while the Topbar only matched `/`, so picking Local or Public dropped the
 * Home underline and icon under a Menubar still showing the home tabs. One
 * predicate, imported by both, keeps them from drifting apart again.
 *
 * Matching is segment-aware: `/lists` covers `/lists` and `/lists/42`, never
 * `/listing` or `/publicity`.
 */
import { I18nTags } from '$lib/i18n/tags';

/**
 * True when `path` is `base` itself or a child of it on a segment boundary.
 * `matchesPath('/groups/server/a.example', '/groups')` → true.
 * `matchesPath('/groupshow', '/groups')` → false.
 */
export function matchesPath(path: string, base: string): boolean {
	return path === base || path.startsWith(`${base}/`);
}

/**
 * Routes covered by the home tab set: the home feed, Local, Public, and the
 * user's lists (`/lists` plus every list page below it).
 */
const HOME_PATH_BASES = ['/local', '/public', '/lists'] as const;

/** True when the path belongs to the home timeline tab set. */
export function isHomePath(path: string): boolean {
	return path === '/' || HOME_PATH_BASES.some((base) => matchesPath(path, base));
}

/**
 * A destination that exists in the Waffle but has no permanent Topbar link
 * (issue #105). The app has more areas than the 64px bar can hold, so an area
 * like Settings or Notifications is reached from the Waffle and then announced
 * in the Topbar only while you are inside it: the label, the icon and the
 * underline appear on arrival and leave with the area. The permanent five
 * (Home, Profile, Explore, Events, Groups) are never joined by these.
 *
 * `labelTag` is the area's own name, not a second wording: the Topbar link
 * and the Waffle tile must read the same word. `icon` is the same Material
 * Symbols glyph the Waffle tile uses, so the two surfaces stay recognisably
 * one destination.
 */
export interface WaffleArea {
	/** Route base; also covers every child route of the area. */
	base: string;
	/** I18n tag for the area's name. */
	labelTag: string;
	/** Material Symbols icon, matching the Waffle tile. */
	icon: string;
}

/**
 * The Waffle-only destinations. Places and Admin stay in this list even when
 * the current server or account cannot open them: the descriptor is route
 * chrome, and the guard lives in the Waffle tile (grey not hide) and in the
 * pages themselves.
 */
export const WAFFLE_ONLY_AREAS: readonly WaffleArea[] = [
	{ base: '/notifications', labelTag: I18nTags.drawer.notifications, icon: 'notifications' },
	{ base: '/settings', labelTag: I18nTags.drawer.settings, icon: 'settings' },
	{ base: '/gatherings', labelTag: I18nTags.gatherings.title, icon: 'videocam' },
	{ base: '/places', labelTag: I18nTags.places.title, icon: 'place' },
	{ base: '/admin', labelTag: I18nTags.nav.admin, icon: 'admin_panel_settings' }
];

/**
 * The Waffle-only area `path` belongs to, or `null` for the five permanent
 * destinations. The Topbar renders the result as an extra active link; the
 * root layout uses it to pick a contextual tab set instead of the home tabs.
 */
export function waffleAreaFor(path: string): WaffleArea | null {
	return WAFFLE_ONLY_AREAS.find((area) => matchesPath(path, area.base)) ?? null;
}
