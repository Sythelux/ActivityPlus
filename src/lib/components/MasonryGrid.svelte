<script lang="ts">
	import { browser } from '$app/environment';
	import type { Snippet } from 'svelte';
	import { STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { waterfallCardWidth, waterfallColumnCount, waterfallGridWidth } from '$lib/waterfall';
	import { planLayout } from '$lib/packer/plan';

	/**
	 * The app's one newspaper packer. Every tiled surface renders
	 * `.masonry-item` children into it, the home timeline included; nothing
	 * else packs. Placement is decided by the pure plan in `$lib/packer/plan`
	 * (spans, leveling, integer pixels); this component only measures, applies
	 * the plan and keeps it current. See STYLE_GUIDE "Newspaper packer required".
	 *
	 * `fit` picks the width rule:
	 * - `'waterfall'` (the canonical card layout): cards are clamped to the
	 *   documented 356-530px band by `waterfall.ts`, the user's setting is a
	 *   ceiling applied last (`columnCeiling(...)`), and the gutter is always
	 *   `TIMELINE_WATER_FALL_GUTTER`. The packed width comes from
	 *   `waterfallGridWidth`, so tiles cannot disagree with their columns.
	 * - `'min-width'` (default, narrow tile walls such as the photo grid and
	 *   the About columns): `minColumnWidth` is a floor and `maxColumns` a cap.
	 *
	 * Spans are opt-in per tile: `data-span="2"` on a `.masonry-item` makes it
	 * cover two columns. Before a wide tile the plan stretches the tiles above
	 * it to one bottom line; a stretched tile gets `data-stretched` and the
	 * `.packer-fill` / `.packer-fill-end` chain inside it grows to fill it.
	 *
	 * The packer owns both axes: `rowGap` (default: the gutter) is the vertical
	 * gap. Callers must not add their own per-item bottom margin.
	 *
	 * Re-plans on: width change, item set change (MutationObserver), any item
	 * resizing (ResizeObserver), and `relayout()` from a caller. Appended
	 * tiles never move tiles already placed, and nothing staggers.
	 * During SSR and before hydration items simply stack vertically.
	 */
	let {
		itemCount = 0,
		fit = 'min-width',
		minColumnWidth = 320,
		maxColumns = 3,
		gutter = TIMELINE_WATER_FALL_GUTTER,
		rowGap,
		transitionMs = 0,
		children
	}: {
		/** Number of `.masonry-item` children; kept for callers, the packer also watches the DOM. */
		itemCount?: number;
		/** Width rule: the shared 356-530px band, or a plain minimum column width. */
		fit?: 'waterfall' | 'min-width';
		/** `'min-width'` only: narrowest a column may get before dropping a column. */
		minColumnWidth?: number;
		/** Column cap; in `'waterfall'` mode pass the user's ceiling (`columnCeiling(...)`). */
		maxColumns?: number;
		/** Column gap. `'waterfall'` mode always uses `TIMELINE_WATER_FALL_GUTTER`. */
		gutter?: number;
		/** Vertical gap between tiles; defaults to the column gap. */
		rowGap?: number;
		/** Glide placed tiles to new positions over this many ms (0: jump). New tiles never glide. */
		transitionMs?: number;
		children: Snippet;
	} = $props();

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let availableWidth = $state(0);

	const isWaterfall = $derived(fit === 'waterfall');
	// `waterfall.ts` measures the band against the shared 24px gutter, so a
	// caller-supplied gutter would make the reported card width disagree with
	// the band it came from.
	const effectiveGutter = $derived(isWaterfall ? TIMELINE_WATER_FALL_GUTTER : gutter);

	const effectiveRowGap = $derived(rowGap ?? effectiveGutter);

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
	// container, `--masonry-item-width` and the tiles are one number;
	// `'min-width'` columns simply fill the measurement.
	const gridWidth = $derived(
		isWaterfall
			? waterfallGridWidth(availableWidth, columnCount)
			: columnWidth * columnCount + effectiveGutter * (columnCount - 1)
	);
	const containerStyle = $derived(
		// `--masonry-gutter` is always set: the packer owns the vertical rhythm in
		// single-column mode too. The packed width is a custom property so the
		// CSS rule below stays the one width authority.
		`--masonry-gutter:${effectiveRowGap}px;${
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

	// The width one column is planned with; a single min-width column fills the root.
	const planColumnWidth = $derived(columnWidth > 0 ? columnWidth : availableWidth);

	function items(): HTMLElement[] {
		if (!containerEl) return [];
		return Array.from(containerEl.children).filter(
			(el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('masonry-item')
		);
	}

	/**
	 * Measure, plan, apply. One read pass and two write passes:
	 * widths first (a tile's height depends on its width), then the natural
	 * heights (stretches removed), then positions and stretches.
	 */
	export function relayout(): void {
		const container = containerEl;
		if (!browser || !container || availableWidth <= 0) return;
		const geometry = {
			columns: columnCount,
			cardWidth: planColumnWidth,
			gutter: effectiveGutter,
			rowGap: effectiveRowGap
		};
		const all = items();
		const spanOf = (el: HTMLElement) => Math.min(columnCount, Math.max(1, Number(el.dataset.span) || 1));

		for (const el of all) {
			const span = spanOf(el);
			const width = `${Math.round(span * planColumnWidth + (span - 1) * effectiveGutter)}px`;
			el.style.width = width;
			el.style.maxWidth = width;
			el.style.minHeight = '';
			delete el.dataset.stretched;
		}

		// `display:none` tiles (the composer slot while the sharebox is open) are
		// left out of the plan entirely, so they leave no gap.
		const visible = all.filter((el) => el.getClientRects().length > 0);
		const heights = visible.map((el) => el.getBoundingClientRect().height);
		const plan = planLayout(
			visible.map((el, i) => ({ span: spanOf(el), height: heights[i] })),
			geometry
		);

		visible.forEach((el, i) => {
			const p = plan.placements[i];
			el.style.position = 'absolute';
			el.style.left = `${p.left}px`;
			el.style.top = `${p.top}px`;
			if (p.height > Math.ceil(heights[i])) {
				el.style.minHeight = `${p.height}px`;
				el.dataset.stretched = '';
			}
		});
		container.style.height = `${plan.height}px`;
		// Mark after positioning, so only a later move can glide.
		requestAnimationFrame(() => {
			for (const el of visible) el.dataset.placed = '';
		});
	}

	let raf = 0;
	function schedule(): void {
		if (!browser) return;
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(relayout);
	}

	// Geometry changes re-plan synchronously after the DOM update.
	$effect(() => {
		void columnCount;
		void planColumnWidth;
		void effectiveGutter;
		void effectiveRowGap;
		void itemCount;
		if (!containerEl) return;
		relayout();
	});

	// Items resizing (comments expanding, the flip, late media) and the item
	// set changing (append, live filtering at the same count) re-plan on the
	// next frame. Our own writes settle to the same sizes, so this converges
	// after one extra pass.
	$effect(() => {
		if (!browser || !containerEl) return;
		const container = containerEl;
		const sizes = new ResizeObserver(schedule);
		const observeAll = () => {
			sizes.disconnect();
			for (const el of items()) sizes.observe(el);
		};
		const members = new MutationObserver(() => {
			observeAll();
			schedule();
		});
		observeAll();
		members.observe(container, { childList: true });
		return () => {
			members.disconnect();
			sizes.disconnect();
			cancelAnimationFrame(raf);
		};
	});
</script>

<div class="masonry-root" bind:this={rootEl}>
	<div
		class="masonry-grid"
		bind:this={containerEl}
		style="{containerStyle}--masonry-transition:{transitionMs}ms;"
	>
		{@render children()}
	</div>
</div>

<style>
	.masonry-root {
		width: 100%;
	}
	.masonry-grid {
		/* The packed width, published by the script as `--masonry-grid-width`.
		   `margin: 0 auto` centres the case where the band is narrower than the
		   page (a single 530px-capped column). Tiles are absolutely positioned
		   against it once the plan is applied. */
		position: relative;
		width: var(--masonry-grid-width, 100%);
		margin: 0 auto;
	}
	/* The page owns the `.masonry-item`s; the width and the vertical gap come
	 * from this wrapper. Before the first plan (SSR, hydration) tiles stack with
	 * `margin-bottom`; once placed they are absolute and the plan's row gap
	 * spaces them. Callers must not add their own bottom margin.
	 *
	 * ONE width authority: the tile renders at exactly the width the
	 * plan positioned it with. A spanning tile gets its wider width inline from
	 * the same arithmetic. Callers must not set a `max-width` on a tile. */
	.masonry-grid :global(.masonry-item) {
		width: var(--masonry-item-width, 100%);
		max-width: var(--masonry-item-width, 100%);
		box-sizing: border-box;
		margin-bottom: var(--masonry-gutter, 0px);
	}
	/* Leveling: a tile stretched down to a wide tile's top passes the extra
	 * height down to the card's own box (border, background), so the card
	 * reaches the line. Each wrapper on the way opts in with `.packer-fill`
	 * (grows and passes on); the box itself with `.packer-fill-end` (grows,
	 * keeps its own display), or `.packer-fill` plus a `.packer-gap` child to
	 * choose where inside the box the space opens. A tile without the chain simply keeps its gap. */
	.masonry-grid :global(.masonry-item[data-stretched]),
	.masonry-grid :global(.masonry-item[data-stretched] .packer-fill) {
		display: flex;
		flex-direction: column;
	}
	.masonry-grid :global(.masonry-item[data-stretched] .packer-fill),
	.masonry-grid :global(.masonry-item[data-stretched] .packer-fill-end) {
		flex-grow: 1;
	}
	/* Inside the card, the extra height opens at its `.packer-gap` (the status
	 * card puts it between the text and the media), so the actions stay at the
	 * foot and the space reads as part of the post, not as a blank strip.
	 * A box with a gap passes the height to it instead of growing evenly. */
	.masonry-grid :global(.masonry-item[data-stretched] .packer-fill:has(> .packer-gap) > :not(.packer-gap)) {
		flex-grow: 0;
	}
	.masonry-grid :global(.masonry-item[data-stretched] .packer-gap) {
		flex-grow: 1;
	}
	.masonry-grid :global(.masonry-item[data-placed]) {
		transition:
			top var(--masonry-transition, 0ms) cubic-bezier(0.2, 0, 0, 1),
			left var(--masonry-transition, 0ms) cubic-bezier(0.2, 0, 0, 1);
	}
	@media (prefers-reduced-motion: reduce) {
		.masonry-grid :global(.masonry-item[data-placed]) {
			transition: none;
		}
	}
</style>
