<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTrendingLinks, type TrendingLink, type DiscoverySource } from '$lib/api/discovery';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Trending links (/explore/links), issue #49.
	 *
	 * PROBE FIRST, SYNTHESIZE SECOND: `GET /api/v1/trends/links` when the
	 * server has it, else link cards aggregated from the public + local
	 * timelines (Phanpy Top-Links style, shares → boosts → favourites). The
	 * source hint discloses which path produced the list.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let links = $state<TrendingLink[]>([]);
	let source = $state<DiscoverySource | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	/** Best-effort host for display (tracking params already stripped upstream). */
	function hostOf(url: string): string {
		try {
			return new URL(url).host;
		} catch {
			return url;
		}
	}

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		let cancelled = false;
		loading = true;
		error = null;

		getTrendingLinks(10)
			.then((result) => {
				if (cancelled) return;
				links = result.links;
				source = result.source;
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error = err instanceof Error ? err.message : String(err);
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

<main class="links-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.explore.sign_in)}</p>
	{:else}
		<header class="page-header">
			<span class="page-eyebrow primary-text-color">{$t(I18nTags.explore.title)}</span>
			<h1 class="page-title">{$t(I18nTags.explore.links_title)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.explore.links_sub)}</p>
			{#if source}
				<p class="source-hint secondary-read-text-color">
					{source === 'server'
						? $t(I18nTags.explore.links_source_server)
						: $t(I18nTags.explore.links_source_synth)}
				</p>
			{/if}
		</header>

		{#if loading}
			<p class="status-hint">{$t(I18nTags.explore.links_loading)}</p>
		{:else if error}
			<p class="status-hint error">{error}</p>
		{:else if links.length === 0}
			<p class="status-hint">{$t(I18nTags.explore.links_empty)}</p>
		{:else}
			<ul class="link-grid">
				{#each links as link (link.url)}
					<li class="link-card dialog-theme-bg-color">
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
									<span class="link-host">{hostOf(link.url)}</span>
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
		{/if}
	{/if}
</main>

<style>
	.links-page {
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

	.link-grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 16px;
	}
	.link-card {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		transition: box-shadow 0.2s;
		overflow: hidden;
	}
	.link-card:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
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
		background: #f0f0f0;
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
		font-size: 15px;
		font-weight: 700;
		line-height: 1.35;
		display: -webkit-box;
		line-clamp: 2;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.link-desc {
		font-size: 13px;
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
		font-size: 12px;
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
