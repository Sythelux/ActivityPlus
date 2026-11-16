/**
 * Area filters.
 *
 * The rule: an area's filter belongs at the end of that area's strip, as a
 * magnifier that opens a surface, never in a box of the area's own. The strip
 * is built in the root layout from the path, so the one thing that decides
 * whether a magnifier appears is this map. It is pinned here because a wrong
 * answer is either a dead control (an action over a page with nothing to
 * narrow) or the second filter affordance the rule exists to remove.
 */
import { describe, expect, it } from 'vitest';
import { AREA_FILTERS, areaFilterFor } from './areaFilter';

describe('areaFilterFor', () => {
	it('gives an area whose page narrows its own data its filter', () => {
		expect(areaFilterFor('/groups')).toBe('groups');
		expect(areaFilterFor('/places')).toBe('places');
	});

	it('gives Admin its filter on the Accounts pane only', () => {
		// The panes are query tabs on one route: Accounts is the default and holds
		// the list; Instance is a form with nothing to narrow.
		expect(areaFilterFor('/admin')).toBe('admin');
		expect(areaFilterFor('/admin', '')).toBe('admin');
		expect(areaFilterFor('/admin', '?tab=unknown')).toBe('admin');
		expect(areaFilterFor('/admin', '?tab=instance')).toBeNull();
		// A stale link to the retired Features pane lands on Accounts, which filters.
		expect(areaFilterFor('/admin', '?tab=features')).toBe('admin');
		expect(areaFilterFor('/administrator')).toBeNull();
	});

	it('carries no magnifier on a route whose page has no filter', () => {
		// Suggested looks a group up over the network and a group's own page
		// filters one member list inside its card; the Places index's siblings and
		// a place detail narrow nothing.
		for (const path of [
			'/groups/suggested',
			'/groups/servers',
			'/groups/server/lemmy.world',
			'/groups/109876543210',
			'/places/following',
			'/places/your-reviews',
			'/places/node/12345',
			'/settings',
			'/'
		]) {
			expect(areaFilterFor(path), path).toBeNull();
		}
	});

	it('decides Events and Explore have no search', () => {
		// Events: a bounded home-timeline scan, narrowed already by when (Upcoming
		// / Past) and whose (Your events / Groups'). Explore: its tabs are
		// destinations, not slices of one list. Neither grows a filter, so neither
		// grows a magnifier, the no-search decision is in STYLE_GUIDE.
		for (const path of ['/events', '/events/past', '/events/your-events', '/explore', '/explore/hot']) {
			expect(areaFilterFor(path), path).toBeNull();
		}
	});

	it('matches a route exactly, never a prefix or a longer path', () => {
		// `/groupsfoo` is not the groups area, and `/groups/` is the same route as
		// `/groups` (a trailing slash is not a different page).
		expect(areaFilterFor('/groups/')).toBe('groups');
		expect(areaFilterFor('/places/')).toBe('places');
		expect(areaFilterFor('/groupsfoo')).toBeNull();
		expect(areaFilterFor('/placesx')).toBeNull();
	});

	it('names every area filter once', () => {
		expect(new Set(AREA_FILTERS).size).toBe(AREA_FILTERS.length);
		for (const area of AREA_FILTERS) {
			expect(areaFilterFor(`/${area}`)).toBe(area);
		}
	});
});
