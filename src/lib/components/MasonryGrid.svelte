<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time, so it can only
	// be loaded (dynamically) in the browser, never during SSR.
	import type Masonry from 'masonry-layout';
	import type { Snippet } from 'svelte';
	import { STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { waterfallCardWidth, waterfallColumnCount, waterfallGridWidth } from '$lib/waterfall';

	/**
	 * The app's newspaper packer: `masonry-layout 4.2.2`, the same library the
	 * stream uses (see STYLE_GUIDE "Newspaper packer required": CSS
	 * `column-count` cannot pack wide tiles). Children must be `.masonry-item`
	 * elements; this wrapper measures its own width, derives the column count
	 * and width, and keeps masonry-layout in sync on resize. It is the only
	 * generic packer: feature components render tiles into it, never packing
	 * themselves.
	 *
	 * `fit` picks the width rule:
	 * - `'waterfall'` (the canonical card layout): cards are clamped to the
	 *   documented 356-530px band by `waterfall.ts`, so the ceiling is the
	 *   band, not whatever the caller guessed, and the user's setting is only
	 *   a ceiling applied last (`columnCeiling(...)`, `Infinity` for Auto).
	 *   The band is measured against the 24px gutter, so this mode keeps
	 *   `TIMELINE_WATER_FALL_GUTTER` and ignores a custom `gutter`. The packed
	 *   width comes from `waterfallGridWidth`, so the tiles cannot be clamped
	 *   away from the columns the packer stepped (#162).
	 * - `'min-width'` (default, narrow tile walls such as the photo grid and
	 *   the About columns): `minColumnWidth` is a floor and `maxColumns` a
	 *   hard cap, with no ceiling, cards simply fill their column.
	 *
	 * This component owns BOTH axes. masonry-layout's `gutter` option is
	 * horizontal only (it spaces columns, never rows), so the vertical rhythm
	 * comes from `margin-bottom: var(--masonry-gutter)` on `.masonry-item`
	 * below. Callers must not add their own per-item bottom margin: the packer
	 * already supplies it, and a second one doubles the gap.
	 *
	 * `itemCount` must change when the item set changes so masonry reloads its
	 * items. Items that grow after hydration (an async tile) are observed and
	 * re-packed. During SSR (and before hydration) items simply stack
	 * vertically, masonry only takes over in the browser.
	 */
	let {
		itemCount = 0,
		fit = 'min-width',
		minColumnWidth = 320,
		maxColumns = 3,
		gutter = TIMELINE_WATER_FALL_GUTTER,
		children
	}: {
		/** Number of `.masonry-item` children; changing it triggers a reload. */
		itemCount?: number;
		/** Width rule: the shared 356-530px band, or a plain minimum column width. */
		fit?: 'waterfall' | 'min-width';
		/** `'min-width'` only: narrowest a column may get before dropping a column. */
		minColumnWidth?: number;
		/** Column cap; in `'waterfall'` mode pass the user's ceiling (`columnCeiling(...)`). */
		maxColumns?: number;
		/** Column gap. `'waterfall'` mode always uses `TIMELINE_WATER_FALL_GUTTER`. */
		gutter?: number;
		children: Snippet;
	} = $props();

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let availableWidth = $state(0);
	// Plain (non-reactive) on purpose: the creation effect owns its lifetime,
	// and reading it reactively would re-trigger that same effect.
	let masonry: Masonry | null = null;

	const isWaterfall = $derived(fit === 'waterfall');
	// `waterfall.ts` measures the band against the shared 24px gutter, so a
	// caller-supplied gutter would make the reported card width disagree with
	// the band it came from.
	const effectiveGutter = $derived(isWaterfall ? TIMELINE_WATER_FALL_GUTTER : gutter);

	const columnCount = $derived(
		isWaterfall
			? availableWidth > 0
				? waterfallColumnCount(availableWidth, maxColumns)
				: 1
			: Math.max(
					1,
					Math.min(
						maxColumns,
						Math.floor((availableWidth + effectiveGutter) / (minColumnWidth + effectiveGutter))
					)
				)
	);
	const columnWidth = $derived(
		isWaterfall
			? availableWidth > 0
				? waterfallCardWidth(availableWidth, columnCount)
				: STATUS_CARD_MIN_WIDTH
			: columnCount > 1
				? (availableWidth - (columnCount - 1) * effectiveGutter) / columnCount
				: 0
	);
	// The packed width: in `'waterfall'` mode it comes from the band, so the
	// container, `--masonry-item-width` and the tiles are one number (#162);
	// `'min-width'` columns simply fill the measurement.
	const gridWidth = $derived(
		isWaterfall
			? waterfallGridWidth(availableWidth, columnCount)
			: columnWidth * columnCount + effectiveGutter * (columnCount - 1)
	);
	const containerStyle = $derived(
		// `--masonry-gutter` is always set: the packer owns the vertical rhythm in
		// single-column mode too, where there is no width to compute. The packed
		// width goes in a custom property rather than an inline `width`:
		// masonry-layout's `destroy()` blanks inline width/height/position, and
		// this component re-creates the packer on every column-width or item-count
		// change, so an inline width would vanish on the next relayout (#162).
		`--masonry-gutter:${effectiveGutter}px;${
			availableWidth > 0 && (columnCount > 1 || isWaterfall)
				? // The band caps cards at 530px, so a single waterfall column is
					// narrower than the page: set the width in one column too.
					`--masonry-grid-width:${gridWidth}px;--masonry-item-width:${columnWidth}px;`
				: ''
		}`
	);

	// Measure the unconstrained root (the grid's own width is derived from this
	// measurement, so observing the grid itself would loop).
	$effect(() => {
		if (!browser || !rootEl) return;
		const measure = () => {
			availableWidth = rootEl?.getBoundingClientRect().width ?? 0;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(rootEl);
		return () => observer.disconnect();
	});

	// (Re)instantiate masonry when the item set or column width changes;
	// destroy() on teardown. Lazily imported so it never loads during SSR.
	$effect(() => {
		if (!browser || !containerEl) return;
		void itemCount;
		void columnWidth;
		void columnCount;
		void effectiveGutter;
		const gutterWidth = effectiveGutter;

		const container = containerEl;
		let cancelled = false;
		let instance: Masonry | null = null;
		// Items are absolutely positioned by masonry, so an item that grows
		// after hydration (async tile content, a wrapped stats line) would
		// overlap its neighbour until the next layout(). Observe the items and
		// relayout whenever one resizes.
		let itemObserver: ResizeObserver | null = null;
		// The item set can change without `itemCount` changing (live filtering
		// can swap which tiles are rendered at the same count), so watch the
		// container's children too and reload items on any membership change.
		let childObserver: MutationObserver | null = null;

		const observeItems = () => {
			itemObserver?.disconnect();
			for (const item of container.querySelectorAll('.masonry-item')) {
				itemObserver?.observe(item);
			}
		};

		import('masonry-layout').then(({ default: MasonryCtor }) => {
			if (cancelled || !container) return;
			instance = new MasonryCtor(container, {
				itemSelector: '.masonry-item',
				gutter: gutterWidth,
				columnWidth: columnWidth || undefined,
				percentPosition: true,
				transitionDuration: 0,
				initLayout: false
			});
			masonry = instance;
			instance.reloadItems?.();
			instance.layout?.();

			itemObserver = new ResizeObserver(() => instance?.layout?.());
			observeItems();

			childObserver = new MutationObserver(() => {
				instance?.reloadItems?.();
				instance?.layout?.();
				observeItems();
			});
			childObserver.observe(container, { childList: true });
		});

		return () => {
			cancelled = true;
			childObserver?.disconnect();
			itemObserver?.disconnect();
			instance?.destroy?.();
			if (masonry === instance) masonry = null;
			instance = null;
		};
	});
</script>

<div class="masonry-root" bind:this={rootEl}>
	<div class="masonry-grid" bind:this={containerEl} style={containerStyle}>
		{@render children()}
	</div>
</div>

<style>
	.masonry-root {
		width: 100%;
	}
	.masonry-grid {
		/* The packed width, published by the script as `--masonry-grid-width`.
		   It stays a CSS rule so the packer's own teardown cannot clear it, and
		   `margin: 0 auto` centres the one case where the band is narrower than
		   the page (a single 530px-capped column). */
		width: var(--masonry-grid-width, 100%);
		margin: 0 auto;
	}
	/* The page owns the `.masonry-item`s; the width and the vertical gutter come
	 * from this wrapper. masonry-layout's `gutter` option is horizontal only, so
	 * `margin-bottom` here is what gives stacked tiles their gap: callers must
	 * not add their own (it would double).
	 *
	 * ONE width authority (#162): the tile renders at exactly the width the
	 * packer positioned it with. `max-width` repeats the same token rather than
	 * a caller's guess, because a tile capped at 530px while the packer stepped
	 * 730.5px columns is what left a 225px gap and a dead strip on /explore/tags.
	 * Callers must not set a `max-width` on a tile. */
	.masonry-grid :global(.masonry-item) {
		width: var(--masonry-item-width, 100%);
		max-width: var(--masonry-item-width, 100%);
		box-sizing: border-box;
		margin-bottom: var(--masonry-gutter, 0px);
	}
</style>
