<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { searchPlaces, type PlaceSearchResult } from '$lib/api/places';
	import { scanPlaceReviewTag, groupPlacePosts } from '$lib/api/placesFeed';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * `/places`, Discover (issue #67). A search box (Nominatim, search-on-
	 * submit per the usage policy, never as-you-type) plus recent
	 * `#PlaceReview` posts grouped by place. Frame-verified design
	 * (`docs/research/places-local.md` §3, 2026-10-08 addendum): the real the old network
	 * Local landing page had no tabs, just featured/circles/own sections
	 * our four-tab shape (Discover/Your circles/Your reviews/Marketplace)
	 * covers the same ground with fediverse-appropriate scope.
	 */
	const searchProvider = $derived($settings.mapsSearchProvider);

	let query = $state('');
	let searching = $state(false);
	let results = $state<PlaceSearchResult[]>([]);
	let searchError: string | null = $state(null);

	async function runSearch(): Promise<void> {
		if (!searchProvider || !query.trim()) return;
		searching = true;
		searchError = null;
		try {
			results = await searchPlaces(searchProvider, query);
		} catch {
			searchError = 'Search failed.';
		} finally {
			searching = false;
		}
	}

	function openResult(result: PlaceSearchResult): void {
		void goto(`/places/${result.osmType}/${result.osmId}`);
	}

	let loadingRecent = $state(true);
	let recentGroups = $state<ReturnType<typeof groupPlacePosts>>([]);

	$effect(() => {
		if (!browser || !$auth.accessToken) {
			loadingRecent = false;
			return;
		}
		scanPlaceReviewTag()
			.then((posts) => {
				recentGroups = groupPlacePosts(posts);
			})
			.catch(() => {})
			.finally(() => {
				loadingRecent = false;
			});
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.places.title)}, {APP_NAME}</title>
</svelte:head>

<main class="places-page">
	<header class="page-header">
		<h1 class="page-title">{$t(I18nTags.places.title)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.places.page_sub)}</p>
	</header>

	{#if !searchProvider}
		<div class="empty-state">
			<span class="material-icons empty-icon">place</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.places.no_maps_provider)}</p>
			<a class="settings-link" href="/settings">{$t(I18nTags.places.no_maps_provider_hint)}</a>
		</div>
	{:else}
		<form
			class="search-form"
			onsubmit={(e) => {
				e.preventDefault();
				void runSearch();
			}}
		>
			<input
				class="search-input"
				type="text"
				bind:value={query}
				placeholder={$t(I18nTags.places.search_placeholder)}
				aria-label={$t(I18nTags.places.search_placeholder)}
			/>
			<button class="places-search-btn" type="submit" disabled={searching || !query.trim()}>
				{$t(I18nTags.places.search_button)}
			</button>
		</form>

		{#if searchError}
			<p class="status-hint">{searchError}</p>
		{/if}

		{#if results.length > 0}
			<ul class="search-results">
				{#each results as result (`${result.osmType}:${result.osmId}`)}
					<li>
						<button type="button" class="result-row" onclick={() => openResult(result)}>
							<span class="material-symbols-outlined result-icon" aria-hidden="true">place</span>
							<span class="result-text">
								<span class="result-name">{result.name}</span>
								<span class="result-address secondary-read-text-color">{result.displayName}</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		<h2 class="section-label">{$t(I18nTags.places.recent_reviews)}</h2>
		{#if loadingRecent}
			<p class="status-hint">{$t(I18nTags.events.loading)}</p>
		{:else if recentGroups.length === 0}
			<p class="status-hint">{$t(I18nTags.places.discover_empty)}</p>
		{:else}
			<div class="places-grid">
				{#each recentGroups as group (group.key)}
					<PlaceTile {group} />
				{/each}
			</div>
		{/if}
	{/if}
</main>

<style>
	.places-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 20px;
	}
	.page-header {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: 24px;
		font-weight: 600;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}
	.search-form {
		display: flex;
		gap: 8px;
		margin-bottom: 16px;
	}
	.search-input {
		flex: 1;
		height: 36px;
		padding: 0 12px;
		border: 1px solid var(--border-subtle, #c2c6d5);
		border-radius: 4px;
		font-size: 14px;
	}
	.places-search-btn {
		padding: 0 16px;
		border-radius: 4px;
		border: 1px solid #0058bd;
		background: #0058bd;
		color: #fff;
		font-weight: 600;
		cursor: pointer;
	}
	.places-search-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.search-results {
		list-style: none;
		margin: 0 0 20px;
		padding: 0;
		border: 1px solid var(--border-subtle, #e0e0e0);
		border-radius: 8px;
		overflow: hidden;
	}
	.result-row {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		border: none;
		background: none;
		text-align: left;
		cursor: pointer;
		font-family: inherit;
		border-bottom: 1px solid var(--border-subtle, #e0e0e0);
	}
	.result-row:last-child {
		border-bottom: none;
	}
	.result-icon {
		color: #d23f31;
	}
	.result-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.result-name {
		font-weight: 600;
		font-size: 14px;
	}
	.result-address {
		font-size: 12px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.section-label {
		font-size: 15px;
		font-weight: 600;
		margin: 8px 0;
	}
	.places-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 12px;
	}
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 48px 24px;
		text-align: center;
	}
	.empty-icon {
		font-size: 64px;
		color: var(--disabled);
		margin-bottom: 16px;
	}
	.empty-text {
		font-size: 16px;
		font-weight: 600;
		margin: 0;
	}
	.settings-link {
		margin-top: 8px;
		color: var(--link, #0058bd);
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
