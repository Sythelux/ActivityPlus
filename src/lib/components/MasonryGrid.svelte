<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time, so it can only
	// be loaded (dynamically) in the browser, never during SSR.
	import type Masonry from 'masonry-layout';
	import type { Snippet } from 'svelte';
	import { TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';

	/**
	 * Reusable newspaper packer: `masonry-layout 4.2.2`, the same library the
	 * stream uses (see STYLE_GUIDE "Newspaper packer required": CSS
	 * `column-count` cannot pack wide tiles). Children must be `.masonry-item`
	 * elements; this wrapper measures its own width, derives the column count
	 * and width, and keeps masonry-layout in sync on resize.
	 *
	 * This component owns BOTH axes. masonry-layout's `gutter` option is
	 * horizontal only (it spaces columns, never rows), so the vertical rhythm
	 * comes from `margin-bottom: var(--masonry-gutter)` on `.masonry-item`
	 * below. Callers must not add their own per-item bottom margin: the packer
	 * already supplies it, and a second one doubles the gap.
	 *
	 * `itemCount` must change when the item set changes so masonry reloads its
	 * items. During SSR (and before hydration) items simply stack vertically,
	 * masonry only takes over in the browser.
	 */
	let {
		itemCount = 0,
		minColumnWidth = 320,
		maxColumns = 3,
		gutter = TIMELINE_WATER_FALL_GUTTER,
		children
	}: {
		/** Number of `.masonry-item` children; changing it triggers a reload. */
		itemCount?: number;
		/** Narrowest a column may get before dropping a column. */
		minColumnWidth?: number;
		maxColumns?: number;
		gutter?: number;
		children: Snippet;
	} = $props();

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let availableWidth = $state(0);
	// Plain (non-reactive) on purpose: the creation effect owns its lifetime,
	// and reading it reactively would re-trigger that same effect.
	let masonry: Masonry | null = null;

	const columnCount = $derived(
		Math.max(
			1,
			Math.min(maxColumns, Math.floor((availableWidth + gutter) / (minColumnWidth + gutter)))
		)
	);
	const columnWidth = $derived(
		columnCount > 1 ? (availableWidth - (columnCount - 1) * gutter) / columnCount : 0
	);
	const containerStyle = $derived(
		// `--masonry-gutter` is always set: the packer owns the vertical rhythm in
		// single-column mode too, where there is no width to compute.
		`--masonry-gutter:${gutter}px;${
			columnCount > 1
				? `width:${columnWidth * columnCount + gutter * (columnCount - 1)}px;--masonry-item-width:${columnWidth}px;`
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
				gutter,
				columnWidth: columnCount === 1 ? undefined : columnWidth,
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
		margin: 0 auto;
	}
	/* The page owns the `.masonry-item`s; the width and the vertical gutter come
	 * from this wrapper. masonry-layout's `gutter` option is horizontal only, so
	 * `margin-bottom` here is what gives stacked tiles their gap: callers must
	 * not add their own (it would double). */
	.masonry-grid :global(.masonry-item) {
		width: var(--masonry-item-width, 100%);
		max-width: 100%;
		box-sizing: border-box;
		margin-bottom: var(--masonry-gutter, 0px);
	}
</style>
