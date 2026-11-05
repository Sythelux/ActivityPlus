<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTrendingLinks, linkHost, isDiscoveryPaused, type TrendingLink } from '$lib/api/discovery';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import FeedEnd from '$lib/components/FeedEnd.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Trending links (/explore/links).
	 *
	 * PROBE FIRST, SYNTHESIZE SECOND: `GET /api/v1/trends/links` when the
	 * server has it, else link cards aggregated from the public + local
	 * timelines (Phanpy Top-Links style, shares → boosts → favourites).
	 * Rate-limited → bail out with a notice instead of aggregating (same
	 * timeline hammering as Hot synthesis).
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let links = $state<TrendingLink[]>([]);
	// Start as loading so first paint never flashes the empty state (see Hot).
	let loading = $state(true);
	let error = $state<string | null>(null);
	let rateLimited = $state(false);

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		let cancelled = false;
		error = null;

		if (isDiscoveryPaused()) {
			rateLimited = true;
			loading = false;
			return;
		}
		loading = true;
		rateLimited = false;

		getTrendingLinks(10)
			.then((result) => {
				if (cancelled) return;
				rateLimited = result.rateLimited;
				if (result.links.length > 0 || !result.rateLimited) {
					links = result.links;
				}
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				rateLimited = isDiscoveryPaused();
				if (!rateLimited) error = err instanceof Error ? err.message : String(err);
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
	<title>{$t(I18nTags.explore.links_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--tight">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.explore.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.explore.links_sub)} />

		{#if rateLimited}
			<div class="notice-row">
				<RateLimitNotice empty={links.length === 0 && !loading} />
			</div>
		{/if}

		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.explore.links_loading)} />
		{:else if error && !rateLimited}
			<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
		{:else if links.length === 0}
			{#if !rateLimited}
				<EmptyState
					icon="link"
					title={$t(I18nTags.pageCopy.empty_no_links_title)}
					description={$t(I18nTags.explore.links_empty)}
				/>
			{/if}
		{:else}
			<ul class="link-grid">
				{#each links as link (link.url)}
					<li class="link-card card-surface card-surface--interactive">
						<a class="link-body" href={link.url} target="_blank" rel="noopener noreferrer nofollow">
							{#if link.image}
								<img class="link-image" src={link.image} alt="" loading="lazy" />
							{/if}
							<span class="link-text">
								<span class="link-title primary-read-text-color">{link.title || link.url}</span>
								{#if link.description}
									<span class="link-desc secondary-read-text-color">{link.description}</span>
								{/if}
								<span class="link-meta secondary-read-text-color">
									<span class="link-host">{linkHost(link.url)}</span>
									<span class="link-counts">
										{$t(I18nTags.explore.links_shares, { count: link.shares })}
										{#if link.boosts > 0} · ↑ {link.boosts}{/if}
										{#if link.favourites > 0} · ★ {link.favourites}{/if}
									</span>
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
			<!-- One fixed-size fetch (probe or aggregate), no next page: end it
			     explicitly instead of mid-card. -->
			<FeedEnd />
		{/if}
	{/if}
</div>

<style>
	.notice-row {
		margin-bottom: 16px;
		max-width: 720px;
	}

	.link-grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 16px;
	}
	/* A link is a card you can open: `.card-surface` owns hairline/radius/fill/
	   rest shadow and the hover lift; `overflow` still clips the 160px
	   link image to the shared corner. */
	.link-card {
		overflow: hidden;
	}
	.link-body {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 0;
		text-decoration: none;
		color: inherit;
		height: 100%;
		box-sizing: border-box;
	}
	.link-image {
		width: 100%;
		height: 160px;
		object-fit: cover;
		background: var(--input-bg);
	}
	.link-text {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 0 14px;
		flex: 1;
		min-width: 0;
	}
	.link-title {
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: 1.4;
		display: -webkit-box;
		line-clamp: 2;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.link-desc {
		font-size: var(--type-small-size);
		line-height: 1.4;
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.link-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		font-size: var(--type-meta-size);
		margin-top: auto;
		padding-top: 4px;
	}
	.link-host {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}
	.link-counts {
		flex-shrink: 0;
	}
	/* bottom padding row for the text block */
	.link-text {
		padding-bottom: 14px;
	}
</style>
