<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time (SSR-unsafe).
	import type Masonry from 'masonry-layout';
	import type { Entity } from 'megalodon';
	import { APP_NAME, STATUS_CARD_MAX_WIDTH, STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTrendingStatuses, buildRankContext, type DiscoverySource } from '$lib/api/discovery';
	import { rankHot, readHotCache, writeHotCache } from '$lib/discovery/rank';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * What's Hot (/explore/hot), issue #49.
	 *
	 * Pipeline: localStorage cache read → probe/synthesize pool
	 * (`getTrendingStatuses`) → `buildRankContext` (followed authors/tags,
	 * UI language) → `rankHot` (base score + MMR diversity) → write cache →
	 * render in a masonry waterfall. Source hint discloses server trends vs
	 * client-side synthesis (PROBE FIRST, SYNTHESIZE SECOND).
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let statuses = $state<Entity.Status[]>([]);
	let source = $state<DiscoverySource | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let containerWidth = $state(0);
	let masonry: Masonry | null = null;

	// Even columns that fit STATUS_CARD_MIN_WIDTH, explicit pixel widths so
	// masonry never has to measure the first item itself.
	const columnCount = $derived.by(() => {
		if (containerWidth <= 0) return 1;
		let n = 1;
		while ((containerWidth - (n + 1) * TIMELINE_WATER_FALL_GUTTER) / (n + 1) >= STATUS_CARD_MIN_WIDTH) {
			n++;
		}
		return n;
	});
	const cardWidth = $derived(
		containerWidth > 0
			? (containerWidth - TIMELINE_WATER_FALL_GUTTER * (columnCount - 1)) / columnCount
			: STATUS_CARD_MAX_WIDTH
	);
	// Before the first measurement, let the container size itself.
	const containerStyle = $derived(
		containerWidth > 0
			? `width:${cardWidth * columnCount + TIMELINE_WATER_FALL_GUTTER * (columnCount - 1)}px;`
			: ''
	);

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
		if (!browser || !containerEl || !isAuthenticated) return;
		void statuses.length;
		void cardWidth;

		let cancelled = false;
		let instance: Masonry | null = null;

		import('masonry-layout').then(({ default: MasonryCtor }) => {
			if (cancelled || !containerEl) return;
			instance = new MasonryCtor(containerEl, {
				itemSelector: '.status-card-container',
				gutter: TIMELINE_WATER_FALL_GUTTER,
				columnWidth: cardWidth,
				percentPosition: false,
				initLayout: false
			});
			masonry = instance;
			instance.reloadItems?.();
			instance.layout?.();
		});

		return () => {
			cancelled = true;
			instance?.destroy?.();
			if (masonry === instance) masonry = null;
			instance = null;
		};
	});

	$effect(() => {
		// Token only exists in the browser, never fetch during SSR.
		if (!browser || !isAuthenticated) return;

		const server = $auth.mastodonServerUri;
		let cancelled = false;

		// Warm start: a fresh ranked cache renders instantly while revalidating.
		const cached = readHotCache(server);
		if (cached && cached.length > 0) {
			statuses = cached;
		}

		loading = statuses.length === 0;
		error = null;

		(async () => {
			try {
				const { statuses: pool, source: poolSource } = await getTrendingStatuses(40);
				const ctx = await buildRankContext();
				const ranked = rankHot(pool, ctx);
				if (cancelled) return;
				// Guard the display assignment like the cache write: an empty
				// revalidation (network blip) must not wipe a fresh warm cache.
				// TTL expiry still clears, readHotCache drops stale entries.
				if (ranked.length > 0) {
					statuses = ranked;
					source = poolSource;
					writeHotCache(server, ranked);
				}
			} catch (err: unknown) {
				if (cancelled) return;
				// Keep the cached render; only surface an error when we have nothing.
				if (statuses.length === 0) {
					error = err instanceof Error ? err.message : String(err);
				}
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.explore.hot_title)}, {APP_NAME}</title>
</svelte:head>

<main class="hot-page" bind:this={rootEl}>
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.explore.sign_in)}</p>
	{:else}
		<header class="page-header">
			<span class="page-eyebrow primary-text-color">{$t(I18nTags.explore.title)}</span>
			<h1 class="page-title">{$t(I18nTags.explore.hot_title)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.explore.hot_sub)}</p>
			{#if source}
				<p class="source-hint secondary-read-text-color">
					{source === 'server'
						? $t(I18nTags.explore.hot_source_server)
						: $t(I18nTags.explore.hot_source_synth)}
				</p>
			{/if}
		</header>

		{#if loading}
			<p class="status-hint">{$t(I18nTags.explore.hot_loading)}</p>
		{:else if error}
			<p class="status-hint error">{error}</p>
		{:else if statuses.length === 0}
			<p class="status-hint">{$t(I18nTags.explore.hot_empty)}</p>
		{:else}
			<div
				class="status-cards-container"
				style={containerStyle}
				bind:this={containerEl}
			>
				{#each statuses as status (status.id)}
					<div class="status-card-container" style="width:{cardWidth}px;">
						<StatusCard {status} />
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</main>

<style>
	.hot-page {
		padding-top: 8px;
	}

	.page-header {
		margin-bottom: 16px;
		max-width: 720px;
	}
	.page-eyebrow {
		display: block;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		margin-bottom: 4px;
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}
	.source-hint {
		margin: 8px 0 0;
		font-size: 12px;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	.status-cards-container {
		margin: 0 auto;
	}
	.status-card-container {
		margin-bottom: 20px;
		box-sizing: border-box;
		transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}
	@media (prefers-reduced-motion: reduce) {
		.status-card-container {
			transition: none;
		}
	}
</style>
