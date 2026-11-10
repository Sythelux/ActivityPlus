<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { APP_NAME } from '$lib/constants';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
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
	 * What's Hot (/explore/hot).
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

<div class="page-frame page-frame--tight">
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
			<MasonryGrid
				fit="waterfall"
				maxColumns={columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode)}
				rowGap={20}
				itemCount={statuses.length}
			>
				{#each statuses as status (status.id)}
					<div class="status-card-container masonry-item">
						<StatusCard {status} />
					</div>
				{/each}
			</MasonryGrid>
			<!-- One fixed-size fetch: no next page exists, so say the list ended
			     instead of stopping mid-card. Not a pager. -->
			<FeedEnd />
		{/if}
	{/if}
</div>

<style>
	/* Width, gap and position come from MasonryGrid. */
	.status-card-container {
		box-sizing: border-box;
	}
</style>
