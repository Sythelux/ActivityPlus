/**
 * The area filter against the style guide.
 *
 * The rule: **an area's filter belongs at the end of that area's strip, as a
 * magnifier that opens a surface. An area never owns a filter box of its own.**
 *
 * `vitest.config.ts` runs Node only, so a component cannot be rendered here.
 * What IS testable is the source, and "two filter affordances on one page" is
 * exactly the kind of defect a rendered assertion would catch late: it is a
 * second `<input>` in a route file, which no type check will ever complain
 * about. Same technique and same narrowness as `search-surfaces.spec.ts`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { areaFilterFor } from '$lib/areaFilter';

function component(name: string): string {
	return readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');
}

/** A route or lib file, by its path under `src/`. */
function under(relative: string): string {
	return readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

/** Every route whose page narrows its own data, and so carries the magnifier. */
const FILTERED_ROUTES = ['routes/groups/+page.svelte', 'routes/places/+page.svelte'];

/**
 * Every route that still draws a search-shaped `<input>` of its own.
 *
 * `FILTERED_ROUTES` above only ever looks at the routes this ticket converted,
 * so on its own it would let a third hand-rolled box arrive green, which is
 * exactly the state the area filter work left behind. This list is the whole set, each entry
 * with the reason it is allowed to exist, so a new one has to be argued for
 * here and a converted one makes the list stale and the test fail.
 */
const HAND_ROLLED = [
	// Sanctioned: it narrows one member list inside the card that holds it.
	'routes/groups/[id]/+page.svelte'
];

/** Route files that render an `<input>` describing itself as a search. */
function routesDrawingASearch(): string[] {
	return readdirSync(new URL('../../routes/', import.meta.url), { recursive: true })
		.map((entry) => String(entry).split('\\').join('/'))
		.filter((entry) => entry.endsWith('.svelte'))
		.filter((entry) =>
			[...under(`routes/${entry}`).matchAll(/<input\b[^>]*>/gs)].some((match) => /search/i.test(match[0]))
		)
		.map((entry) => `routes/${entry}`)
		.sort();
}

describe('an area filter reaches the strip, not a box of its own', () => {
	it('keeps Groups -> Suggested free of a standing find button', () => {
		const page = under('routes/groups/suggested/+page.svelte');
		expect(page).toContain('<GroupLookup');
		expect(page).not.toMatch(/<input\b/);
		expect(page).not.toMatch(/find-btn|search-row|find_a_group/);
		// Create group stays greyed, and its reason is visible text linked by
		// aria-describedby, not a tooltip (Grey needs a visible reason).
		expect(page).toMatch(/aria-describedby="create-group-reason"/);
		expect(page).toMatch(/id="create-group-reason"/);
		expect(page).not.toMatch(/title=\{\$t\(I18nTags\.groups\.create_group_hint/);
	});

	it('offers the lookup action only on /groups/suggested, and it is not an area filter', () => {
		const layout = under('routes/+layout.svelte');
		expect(layout).toMatch(/id: 'find-group'/);
		expect(layout).toMatch(/=== '\/groups\/suggested'/);
		expect(layout).toContain('...groupLookupAction');
		expect(areaFilterFor('/groups/suggested')).toBeNull();
		const row = component('GroupLookup.svelte');
		expect(row).toContain('variant="lookup"');
		expect(row).not.toMatch(/<input\b/);
		expect(component('SearchField.svelte')).toContain("'lookup'");
	});

	it('draws the composer place search through the lookup placement, not a field of its own', () => {
		const dialog = component('PlaceSearchDialog.svelte');
		expect(dialog).toContain('<SearchField');
		expect(dialog).toContain('variant="lookup"');
		expect(dialog).not.toMatch(/<input\b/);
		expect(dialog).not.toContain('search-input');
		expect(dialog).not.toContain('search-submit');
		// Submit-only: Nominatim forbids as-you-type queries.
		expect(dialog).not.toMatch(/\boninput=/);
		expect(dialog).toContain('onsubmit=');
	});

	it('draws the row through the one control', () => {
		const row = component('AreaFilter.svelte');
		expect(row).toContain('<SearchField');
		// A second field would be a second filter implementation.
		expect(row).not.toMatch(/<input\b/);
		// The control owns the copy, so an area cannot label its filter.
		expect(row).not.toMatch(/\bplaceholder=/);
	});

	it('gives the control a filter placement instead of a new component', () => {
		const control = component('SearchField.svelte');
		expect(control).toContain("'bar' | 'page' | 'entry' | 'filter'");
		expect(control).toContain('I18nTags.filter.label');
		expect(control).toContain('I18nTags.filter.clear');
		expect(control).toContain('I18nTags.filter.close');
	});

	it('leaves no standing filter box on a page that carries the magnifier', () => {
		for (const route of FILTERED_ROUTES) {
			const page = under(route);
			expect(page, route).toContain('<AreaFilter');
			// Gone, not hidden: no field, and no retired filter-row classes.
			expect(page, route).not.toMatch(/<input\b/);
			expect(page, route).not.toMatch(/filter-row|filter-input|search-row/);
			// The per-area filter labels retire with the box: the control owns them.
			expect(page, route).not.toMatch(/mine_filter|places\.search_global/);
		}
	});

	it('wires the trailing action through the one area-filter map', () => {
		const layout = under('routes/+layout.svelte');
		expect(layout).toContain('areaFilterFor');
		expect(layout).toContain('openAreaFilter');
		for (const area of ['groups', 'places', 'admin']) {
			expect(layout, area).toContain(`areaFilterAction('${area}')`);
		}
	});

	it('hands the layout the query string, so Admin panes without a list get no magnifier', () => {
		// `areaFilterFor(path)` alone treated every Admin pane as Accounts, so the
		// strip ended with "Filter this page" on Instance too. The pure function
		// is right only if the layout passes it the search.
		const layout = under('routes/+layout.svelte');
		expect(layout).toMatch(/areaFilterFor\(\s*path\s*,\s*page\.url\.search\s*\)/);
		expect(layout).not.toMatch(/areaFilterFor\(\s*path\s*\)/);
	});

	it('draws a search box of its own only where the list above names it', () => {
		// The sweep is over every route, not over the routes already converted:
		// a filter box that arrives without being named here is the second
		// affordance the rule forbids.
		expect(routesDrawingASearch()).toEqual(HAND_ROLLED);
	});

	it('leaves no standing accounts box on Admin', () => {
		// Admin keeps real form inputs on its Instance pane, so the check is on
		// the retired box specifically, and the sweep below covers any new one.
		const page = under('routes/admin/+page.svelte');
		expect(page).toContain('<AreaFilter area="admin"');
		expect(page).not.toMatch(/account_query|search-row|accounts_search/);
	});

	it('draws the Settings search row through the filter placement', () => {
		const layout = under('routes/settings/+layout.svelte');
		expect(layout).toContain('<SearchField');
		expect(layout).toContain('variant="filter"');
		expect(layout).not.toMatch(/<input\b|search-field|search-clear|search-input/);
		// Its strip action and store stay: the row is opened from the magnifier.
		expect(layout).toContain('settingsSearchOpen');
	});

	it('keeps the filter out of the areas that have none', () => {
		// Events' four tabs already narrow by when and whose, and its dataset is a
		// bounded timeline scan; Explore's tabs are destinations. Neither has a
		// filter surface, so neither strip may carry the action, and no route may
		// grow a box of its own instead.
		for (const route of ['routes/events/+page.svelte', 'routes/explore/+page.svelte']) {
			const page = under(route);
			expect(page, route).not.toContain('<AreaFilter');
			expect(page, route).not.toMatch(/<input\b/);
		}
	});
});
