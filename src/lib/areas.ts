/**
 * Area identities and the colour role each one owns.
 *
 * An "area" is a place in the app that the two chrome bars can announce: the
 * five permanent Topbar destinations, the Waffle-only areas, and the two
 * Waffle tiles that are also a slice of Explore (What's Hot, People). Lists is
 * the Lists route but shares the Places hue, because the approved palette
 * spends one red on both: one palette entry, two routes.
 *
 * The decision this file implements (human, 2026-11-04): **one hue per area**,
 * applied to **both** surfaces, the Topbar's destination item and the
 * Menubar's active tab, so the area you are in reads the same in the bar and
 * in the menu. Every area has a hue; none falls back to the global active role
 * except a route that belongs to no area at all (a status page, `/search`),
 * which keeps `--primary`.
 *
 * Two tones per area, never two hues:
 * - `fill` is the area's filled control: its local primary action, its Waffle
 *   swatch. It carries a white label in both themes (`--area-on-fill`).
 * - `ink` is the area's mark on a chrome surface: the active destination's
 *   label and its 3px underline, the active Menubar tab and a hovering
 *   sibling. Same hue and chroma as the fill; its lightness is the one that
 *   reads as text on the bar.
 *
 * The tokens themselves live in `src/lib/themes/presets.ts` (one preset per
 * theme) and are mirrored for the pre-hydration fallback in
 * `src/lib/styles/theme.css`. This module owns the **map**: which custom
 * property an area reads, in one place, so a third surface cannot invent a
 * second spelling.
 */
/** Every area that owns a hue; `areaFor` in `navigation.ts` resolves a route. */
export type AreaId =
	| 'home'
	| 'profile'
	| 'explore'
	| 'events'
	| 'groups'
	| 'people'
	| 'notifications'
	| 'whats-hot'
	| 'gatherings'
	| 'places'
	| 'settings';

/** The two custom properties one area owns. */
export interface AreaColours {
	/** Filled control (area action, Waffle swatch): a white-label fill. */
	fill: string;
	/** The area's mark on chrome: active label, its underline, tab hover. */
	ink: string;
}

/**
 * Area → token names. Every `AreaId` appears exactly once, and the spec holds
 * this map against both presets, so a new area cannot ship without both tones.
 */
export const AREA_COLOURS: Record<AreaId, AreaColours> = {
	home: { fill: '--area-home', ink: '--area-home-ink' },
	profile: { fill: '--area-profile', ink: '--area-profile-ink' },
	explore: { fill: '--area-explore', ink: '--area-explore-ink' },
	events: { fill: '--area-events', ink: '--area-events-ink' },
	groups: { fill: '--area-groups', ink: '--area-groups-ink' },
	people: { fill: '--area-people', ink: '--area-people-ink' },
	notifications: { fill: '--area-notifications', ink: '--area-notifications-ink' },
	'whats-hot': { fill: '--area-whats-hot', ink: '--area-whats-hot-ink' },
	gatherings: { fill: '--area-gatherings', ink: '--area-gatherings-ink' },
	places: { fill: '--area-places', ink: '--area-places-ink' },
	settings: { fill: '--area-settings', ink: '--area-settings-ink' }
};

/**
 * The inline custom properties a bar declares once for the area it is
 * announcing. An empty string for a route outside every area, so the bar's
 * `var(--area-current-ink, var(--primary))` falls back to the global active
 * role.
 */
export function areaInkStyle(area: AreaId | null | undefined): string {
	if (!area) return '';
	return `--area-current-ink: var(${AREA_COLOURS[area].ink});`;
}
