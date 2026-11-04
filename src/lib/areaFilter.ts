/**
 * Area filters: where an area's filter lives (issue #147).
 *
 * The rule this file encodes:
 *
 * > **An area's filter belongs at the end of that area's strip, as a magnifier
 * > that opens a surface. An area never owns a filter box of its own.**
 *
 * The Menubar is the only sub-navigation (`$lib/menubar`, #128 Step 2), so a
 * filter, which narrows the area you are already in, is the same kind of
 * thing as its tabs and belongs to the same strip. Settings shipped the
 * capability first; this map is what the other areas consult.
 *
 * Only a route whose **page** has data to narrow carries the magnifier. An
 * action that opened nothing would be a dead control, and a page that keeps a
 * standing filter box beside it would be exactly the second affordance the
 * rule exists to remove.
 */

/** The areas whose page narrows its own data, and so end their strip with one. */
export const AREA_FILTERS = ['groups', 'places'] as const;

export type AreaFilterArea = (typeof AREA_FILTERS)[number];

/**
 * The area filter the current route opens, or `null` when that route's page has
 * no filter surface.
 *
 * Exact paths, never prefixes: `/groups/suggested` is a lookup over remote
 * group providers and `/groups/<id>` filters one group's member list inside
 * its own card, so neither is the area's filter; the Places index's siblings
 * (`/places/following`, `/places/your-reviews`, a place detail) narrow nothing.
 * `/events` and `/explore` resolve to `null` by decision, not by omission, see
 * STYLE_GUIDE's "an area filter reaches the strip" clause for the reason.
 */
export function areaFilterFor(path: string): AreaFilterArea | null {
	const clean = path.replace(/\/+$/, '') || '/';
	if (clean === '/groups') return 'groups';
	if (clean === '/places') return 'places';
	return null;
}
