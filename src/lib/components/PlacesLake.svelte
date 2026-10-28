<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time (SSR-unsafe).
	import type Masonry from 'masonry-layout';
	import { STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import type { PlaceGroup } from '$lib/api/placesFeed';
	import { resolvePlaceLink, type PlaceDetails } from '$lib/api/places';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { waterfallCardWidth, waterfallColumnCount } from '$lib/waterfall';
	import PlaceTile from '$lib/components/PlaceTile.svelte';

	/**
	 * The places tabs' packed lake: same fit rules as Explore / the timeline
	 * (fixed-width cards ≥ STATUS_CARD_MIN_WIDTH, 24px gutter, column count
	 * changes, `masonry-layout` packs). Tiles grow once their place resolves,
	 * so every item is watched and the lake re-lays out on any height change.
	 *
	 * Places resolve here, not per tile on mount (request budget): an item
	 * is looked up once it comes within ~one screen of the viewport, through
	 * `resolvePlaceLink` (Nominatim, 1 req/s, cached 24h).
	 */
	let { groups }: { groups: PlaceGroup[] } = $props();

	let resolved = $state<Record<string, PlaceDetails | null>>({});
	const requested = new Set<string>();

	function resolve(group: PlaceGroup) {
		const provider = $settings.mapsSearchProvider;
		if (!provider || requested.has(group.key)) return;
		requested.add(group.key);
		resolvePlaceLink(provider, group.link)
			.then((place) => (resolved[group.key] = place))
			.catch(() => (resolved[group.key] = null));
	}

	/** Resolve a tile's place when it nears the viewport. */
	function resolveWhenVisible(node: HTMLElement, group: PlaceGroup) {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					resolve(group);
					observer.disconnect();
				}
			},
			{ rootMargin: '100% 0px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let containerWidth = $state(0);
	let masonry: Masonry | null = null;

	// The shared band rule (issue #88): the lake no longer stops at 3 columns,
	// and it honours the user's column ceiling like the timeline.
	const columnCount = $derived(
		containerWidth > 0
			? waterfallColumnCount(containerWidth, columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode))
			: 1
	);
	const cardWidth = $derived(
		containerWidth > 0 ? waterfallCardWidth(containerWidth, columnCount) : STATUS_CARD_MIN_WIDTH
	);
	const containerStyle = $derived(
		containerWidth > 0 ? `width:${cardWidth * columnCount + TIMELINE_WATER_FALL_GUTTER * (columnCount - 1)}px;` : ''
	);

	function relayout() {
		masonry?.reloadItems?.();
		masonry?.layout?.();
	}

	$effect(() => {
		if (!browser || !rootEl) return;
		const measure = () => {
			containerWidth = rootEl?.getBoundingClientRect().width ?? 0;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(rootEl);
		return () => observer.disconnect();
	});

	$effect(() => {
		if (!browser || !containerEl) return;
		void cardWidth;
		let cancelled = false;
		let instance: Masonry | null = null;
		import('masonry-layout').then(({ default: MasonryCtor }) => {
			if (cancelled || !containerEl) return;
			instance = new MasonryCtor(containerEl, {
				itemSelector: '.places-item',
				gutter: TIMELINE_WATER_FALL_GUTTER,
				columnWidth: cardWidth,
				percentPosition: false,
				initLayout: false
			});
			masonry = instance;
			relayout();
		});
		return () => {
			cancelled = true;
			instance?.destroy?.();
			if (masonry === instance) masonry = null;
		};
	});

	/** Watch one item's height (a tile resolving its place) and re-pack. */
	function watchHeight(node: HTMLElement) {
		const observer = new ResizeObserver(() => relayout());
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}
</script>

<div class="places-lake" bind:this={rootEl}>
	<div class="places-masonry" style={containerStyle} bind:this={containerEl}>
		{#each groups as group (group.key)}
			<div class="places-item" style="width:{cardWidth}px;" use:watchHeight use:resolveWhenVisible={group}>
				<PlaceTile {group} place={resolved[group.key] ?? null} />
			</div>
		{/each}
	</div>
</div>

<style>
	.places-masonry {
		margin: 0 auto;
	}
	.places-item {
		margin-bottom: 20px;
	}
</style>
