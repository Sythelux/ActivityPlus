<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time (SSR-unsafe).
	import type Masonry from 'masonry-layout';
	import type { Entity } from 'megalodon';
	import { APP_NAME, STATUS_CARD_MAX_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { waterfallCardWidth, waterfallColumnCount } from '$lib/waterfall';
	import { auth } from '$lib/stores/auth';
	import { getHotStream, isDiscoveryPaused } from '$lib/api/discovery';
	import { readHotCache } from '$lib/discovery/rank';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import FeedEnd from '$lib/components/FeedEnd.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * What's Hot (/explore/hot): issue #49.
	 *
	 * Pipeline (cache-first): localStorage cache read → if fresh, paint and
	 * skip the network entirely until the rank TTL expires; if the discovery
	 * circuit breaker is open (429 cooldown), serve stale/empty with a
	 * non-blocking notice; otherwise probe/synthesize pool → rank context →
	 * `rankHot` → write cache → render (single-flight inside `getHotStream`,
	 * PROBE FIRST, SYNTHESIZE SECOND).
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let statuses = $state<Entity.Status[]>([]);
	// Start as loading: the `$effect` below resolves cache/rate-limit/network
	// after first paint, starting at `false` flashed the empty state first.
	let loading = $state(true);
	let error = $state<string | null>(null);
	// Bail-out signal: the server rate-limited us (or we're still cooling down).
	let rateLimited = $state(false);

	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let containerWidth = $state(0);
	let masonry: Masonry | null = null;

	// The shared band rule (issue #88), with the user's column ceiling, and
	// explicit pixel widths so masonry never has to measure the first item
	// itself. A single column keeps this page's full-width card, as before.
	const columnCount = $derived(
		containerWidth > 0
			? waterfallColumnCount(containerWidth, columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode))
			: 1
	);
	const cardWidth = $derived(
		containerWidth <= 0
			? STATUS_CARD_MAX_WIDTH
			: columnCount === 1
				? containerWidth
				: waterfallCardWidth(containerWidth, columnCount)
	);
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
		error = null;

		// Warm start: a fresh ranked cache renders instantly, and (cache-first
		// policy) we SKIP network revalidation entirely until the TTL expires.
		const cached = readHotCache(server);
		if (cached && cached.length > 0) {
			statuses = cached;
			loading = false;
			rateLimited = isDiscoveryPaused(server);
			return;
		}

		// Circuit open (429 cooldown): paint stale cache if any, show the
		// bail-out notice, fire ZERO further requests.
		if (isDiscoveryPaused(server)) {
			const stale = readHotCache(server, { allowStale: true });
			if (stale && stale.length > 0) statuses = stale;
			loading = false;
			rateLimited = true;
			return;
		}

		loading = statuses.length === 0;
		rateLimited = false;

		// Cold path: shared single-flight loader (probe → rank → cache).
		void getHotStream(server)
			.then((result) => {
				if (cancelled) return;
				rateLimited = result.rateLimited;
				// Guard the display assignment like the cache write: an empty
				// revalidation (network blip) must not wipe a fresh warm cache.
				// TTL expiry still clears the warm path, readHotCache only
				// hands expired/small entries to allowStale readers.
				if (result.statuses.length > 0) {
					statuses = result.statuses;
				}
				// Never surface a raw error page when rate-limited, the notice
				// covers it and we keep whatever we already rendered.
				if (result.rateLimited) error = null;
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				// Keep the cached render; only surface an error when we have nothing
				// and we were not rate-limited.
				if (statuses.length === 0 && !isDiscoveryPaused(server)) {
					error = err instanceof Error ? err.message : String(err);
				}
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.explore.hot_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--tight" bind:this={rootEl}>
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.explore.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.explore.hot_sub)} />

		{#if rateLimited}
			<!-- Non-blocking bail-out: show what we have (or explain the pause), never a dead spinner. -->
			<RateLimitNotice empty={statuses.length === 0 && !loading} />
		{/if}

		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.explore.hot_loading)} />
		{:else if error && !rateLimited}
			<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
		{:else if statuses.length === 0}
			{#if !rateLimited}
				<EmptyState
					icon="local_fire_department"
					title={$t(I18nTags.pageCopy.empty_nothing_hot_title)}
					description={$t(I18nTags.explore.hot_empty)}
				/>
			{/if}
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
			<!-- One fixed-size fetch: no next page exists, so say the list ended
			     instead of stopping mid-card (#164). Not a pager. -->
			<FeedEnd />
		{/if}
	{/if}
</div>

<style>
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
