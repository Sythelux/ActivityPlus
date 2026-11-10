/**
 * Explore says when a list has ended (issue #164).
 *
 * Measured on the live app: `/explore` showed 9 cards and stopped, `/explore/hot`
 * 40, `/explore/links` 8, `/explore/suggestions` 44, and not one
 * `.load-more-sentinel`, so every tab ended mid-card and read as "still
 * loading". Worse, Discover's only way onward ("What's Hot · See all") was
 * gated on `hotSource`, which only the NETWORK path assigns: the warm-cache
 * path paints from localStorage, which cannot restore a source, so every load
 * after the first ended on a bare status card.
 *
 * None of these feeds paginate, and this ticket must not make them: they are
 * one fixed-size request each. The tag timeline's paging is issue #165. These
 * assertions are on the source because `vitest.config.ts` is Node-only (no
 * component rendering), and each one is exactly the shape of the regression it
 * guards.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Read a file under `src/`. */
function source(relative: string): string {
	return readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
}

const routes = {
	discover: source('routes/explore/+page.svelte'),
	hot: source('routes/explore/hot/+page.svelte'),
	links: source('routes/explore/links/+page.svelte'),
	suggestions: source('routes/explore/suggestions/+page.svelte'),
	tags: source('routes/explore/tags/+page.svelte')
};

describe('Discover keeps its hand-off on a warm cache', () => {
	/** The hot branch: from the card loop to the end of the list block. */
	const hotBranch = () => {
		const start = routes.discover.indexOf('{#each hotStatuses');
		expect(start, 'the hot list block moved').toBeGreaterThan(-1);
		return routes.discover.slice(start);
	};

	it('renders the "See all" card whenever the list is ready, not when a source is known', () => {
		const branch = hotBranch();
		const card = branch.indexOf('href="/explore/hot"');
		const sourceGate = branch.indexOf('{#if hotSource}');

		expect(card, 'the hand-off card is gone').toBeGreaterThan(-1);
		// The card must come BEFORE the source gate: `hotSource` may only guard
		// the paragraph. Gating the card on it is the bug, a warm cache has
		// statuses but no source.
		expect(sourceGate).toBeGreaterThan(card);
	});

	it('keeps the source paragraph conditional, so a cache-only load still shows a card', () => {
		const branch = hotBranch();
		const start = branch.indexOf('{#if hotSource}');
		const gate = branch.slice(start, branch.indexOf('{/if}', start));

		expect(gate).toContain('hot_source_server');
		expect(gate).toContain('hot_source_synth');
		// The gate wraps one paragraph, never the card chrome: if it ever holds
		// the head or the tile again, a warm cache loses the hand-off.
		expect(gate).toContain('widget-empty');
		expect(gate).not.toContain('class="explore-item');
		expect(gate).not.toContain('widget-head');
	});

	it('re-packs when the source paragraph arrives', () => {
		// The paragraph appears after `loadingHot` flips and changes the card's
		// height. The one packer re-plans on any tile resizing (#185), so the
		// page must use it rather than a private copy that caches sizes.
		expect(routes.discover).toContain('<MasonryGrid');
		expect(routes.discover).not.toContain("import('masonry-layout')");
	});
});

describe('the fixed-size tabs end explicitly', () => {
	it.each(['hot', 'links', 'suggestions'] as const)('%s ends with the shared end state', (tab) => {
		expect(routes[tab]).toContain('<FeedEnd />');
	});

	it('draws that end state through the waterfall’s own sentinel pattern', () => {
		const feedEnd = source('lib/components/FeedEnd.svelte');
		expect(feedEnd).toContain('class="load-more-sentinel"');
		expect(feedEnd).toContain('status-hint');
		// Same measurement the ticket used: a `.load-more-sentinel` per list.
		expect(feedEnd).toContain('aria-live="polite"');
	});

	it('does not invent pagination on any of them', () => {
		for (const tab of ['hot', 'links', 'suggestions', 'discover'] as const) {
			expect(routes[tab], tab).not.toContain('IntersectionObserver');
			expect(routes[tab], tab).not.toContain('max_id');
			expect(routes[tab], tab).not.toContain('loadMore');
		}
	});

	it('leaves the tags rail without an end state, and its timeline to #165', () => {
		// A rail is a rail: its rows are a menu, not a feed that ran out.
		expect(routes.tags).not.toContain('<FeedEnd');
	});
});
