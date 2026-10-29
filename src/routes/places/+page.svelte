<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { searchPlaces, type PlaceSearchResult } from '$lib/api/places';
	import { resolvePlaceLink, type PlaceDetails } from '$lib/api/places';
	import {
		scanPlaceReviewTag,
		scanHomeTimelineForPlaces,
		scanAccountStatusesForPlaces,
		groupPlacePosts,
		type PlaceGroup,
		type PlacePost
	} from '$lib/api/placesFeed';
	import { aggregatePlaceScore } from '$lib/api/placeReviews';
	import { CATEGORY_ORDER, distanceKm, placeCategory, type PlaceCategory } from '$lib/places/categories';
	import PlacesHeader from '$lib/components/PlacesHeader.svelte';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import RecommendedPlaces from '$lib/components/RecommendedPlaces.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * `/places`: Discover (issue #67), the 2014 Local landing
	 * (`Scripts/.out/specs/local-mid2013-local-tab-place-page/` 0008/0009):
	 * "Recommended places near {home area}", a "Your places" card and
	 * category rows. Places come from `#PlaceReview`, your Following scan
	 * (home + direct conversations) and your own posts, grouped by place,
	 * ranked by review count × average, resolved in rank order (Nominatim
	 * paces itself at 1 req/s, cached 24h) and, with a home area set, kept
	 * within 25 km of it. The search box stays until the top-bar search
	 * takes over place search (`place:`). Frame-verified design
	 * (`docs/research/places-local.md` §3, 2026-10-08 addendum): the real the old network
	 * Local landing page had no tabs, just featured/circles/own sections;
	 * our four-tab shape (Discover/Following/Your reviews/Marketplace)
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

	const RADIUS_KM = 25;
	const MAX_RESOLVE = 18;
	const ROW_SIZE = 3;

	let loading = $state(true);
	let groups = $state<PlaceGroup[]>([]);
	let ownReviewCount = $state(0);
	let resolved = $state<Record<string, PlaceDetails | null>>({});
	let expanded = $state<Partial<Record<PlaceCategory, boolean>>>({});

	const homeArea = $derived($settings.mapsHomeArea);

	function rank(group: PlaceGroup): number {
		const score = aggregatePlaceScore(group.posts.map((p) => p.review).filter((r): r is number => r !== null));
		return score ? score.reviewCount * score.average + group.posts.length / 100 : group.posts.length / 100;
	}

	$effect(() => {
		if (!browser || !$auth.accessToken || !searchProvider) {
			loading = false;
			return;
		}
		let cancelled = false;
		const me = $auth.currentUserAccount?.id;
		Promise.all([
			scanPlaceReviewTag().catch(() => [] as PlacePost[]),
			scanHomeTimelineForPlaces().catch(() => [] as PlacePost[]),
			me ? scanAccountStatusesForPlaces(me).catch(() => [] as PlacePost[]) : Promise.resolve([] as PlacePost[])
		]).then(async ([tagged, following, own]) => {
			if (cancelled) return;
			ownReviewCount = own.filter((p) => p.review !== null).length;
			groups = groupPlacePosts([...tagged, ...following, ...own]).sort((a, b) => rank(b) - rank(a));
			loading = false;
			// Resolve in rank order; each lookup is paced and cached by places.ts.
			for (const group of groups.slice(0, MAX_RESOLVE)) {
				if (cancelled) return;
				const place = await resolvePlaceLink(searchProvider, group.link).catch(() => null);
				if (!cancelled) resolved[group.key] = place;
			}
		});
		return () => {
			cancelled = true;
		};
	});

	/** Resolved places, inside the home area's radius when one is set, still in rank order. */
	const nearby = $derived(
		groups.flatMap((group) => {
			const place = resolved[group.key];
			if (!place) return [];
			if (homeArea && distanceKm(homeArea, place) > RADIUS_KM) return [];
			return [{ group, place }];
		})
	);
	const recommended = $derived(nearby.filter(({ group }) => group.posts.some((p) => p.review !== null)).slice(0, 8));
	const rows = $derived(
		CATEGORY_ORDER.map((category) => ({
			category,
			items: nearby.filter(({ place }) => placeCategory(place.category, place.type) === category)
		})).filter((row) => row.items.length > 0)
	);
	const categoryLabel: Record<PlaceCategory, string> = {
		food: I18nTags.places.category_food,
		culture: I18nTags.places.category_culture,
		outdoors: I18nTags.places.category_outdoors,
		sports: I18nTags.places.category_sports,
		shopping: I18nTags.places.category_shopping,
		other: I18nTags.places.category_other
	};
</script>

<svelte:head>
	<title>{$t(I18nTags.places.title)}, {APP_NAME}</title>
</svelte:head>

<main class="places-page">
	<PlacesHeader title={$t(I18nTags.places.tab_discover)} sub={$t(I18nTags.places.page_sub)} />

	{#if !searchProvider}
		<div class="empty-state">
			<span class="material-icons empty-icon">place</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.places.no_maps_provider)}</p>
			<a class="settings-link" href="/settings/services">{$t(I18nTags.places.no_maps_provider_hint)}</a>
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

		{#if loading}
			<p class="status-hint">{$t(I18nTags.places.loading_places)}</p>
		{:else if groups.length === 0}
			<p class="status-hint">{$t(I18nTags.places.discover_empty)}</p>
		{:else}
			<div class="landing">
				<div class="lead">
					<RecommendedPlaces items={recommended} areaName={homeArea?.name ?? null} tileTemplate={$settings.mapsTileTemplate} />
					{#if !homeArea}
						<p class="status-hint small">{$t(I18nTags.places.set_home_area)}</p>
					{/if}
				</div>
				<a class="your-places" href="/places/your-reviews">
					<h2 class="card-title">{$t(I18nTags.places.your_places)}</h2>
					<span class="your-count">
						<span class="material-symbols-outlined" aria-hidden="true">edit</span>
						{ownReviewCount === 0
							? $t(I18nTags.places.your_places_none)
							: ownReviewCount === 1
								? $t(I18nTags.places.your_places_one)
								: $t(I18nTags.places.your_places_count, { count: ownReviewCount })}
					</span>
				</a>
			</div>

			{#each rows as row (row.category)}
				<section class="category-row">
					<header class="row-head">
						<h2 class="card-title">{$t(categoryLabel[row.category])}</h2>
						{#if row.items.length > ROW_SIZE}
							<button class="row-toggle" type="button" onclick={() => (expanded[row.category] = !expanded[row.category])}>
								{expanded[row.category] ? $t(I18nTags.places.show_less) : $t(I18nTags.places.view_all)}
							</button>
						{/if}
					</header>
					<div class="row-tiles">
						{#each expanded[row.category] ? row.items : row.items.slice(0, ROW_SIZE) as item (item.group.key)}
							<PlaceTile group={item.group} place={item.place} />
						{/each}
					</div>
				</section>
			{/each}
		{/if}
	{/if}
</main>

<style>
	.places-page {
		padding-top: 8px;
	}
	.search-form {
		max-width: 720px;
		display: flex;
		gap: 8px;
		margin-bottom: 16px;
	}
	.search-input {
		flex: 1;
		height: 36px;
		padding: 0 12px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: 14px;
	}
	.places-search-btn {
		padding: 0 16px;
		border-radius: 2px;
		border: none;
		background: var(--primary);
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
	}
	.places-search-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--primary) 75%, black);
	}
	.places-search-btn:disabled {
		background: var(--disabled);
		cursor: not-allowed;
	}
	.search-results {
		list-style: none;
		max-width: 720px;
		margin: 0 0 20px;
		padding: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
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
		border-bottom: 1px solid var(--border-color);
		color: var(--text);
	}
	.result-row:last-child {
		border-bottom: none;
	}
	.result-icon {
		color: var(--secondary-text);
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
	.landing {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
		margin-bottom: 24px;
	}
	.your-places {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px 20px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		color: var(--text);
		text-decoration: none;
	}
	.your-places:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.16);
	}
	.your-count {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--secondary-text);
	}
	.card-title {
		margin: 0;
		font-size: 18px;
		font-weight: 400;
		color: var(--text);
	}
	.category-row {
		margin-bottom: 24px;
	}
	.row-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 12px;
	}
	.row-toggle {
		border: none;
		background: none;
		color: var(--primary);
		font-family: var(--font-family);
		font-size: 13px;
		cursor: pointer;
	}
	.row-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 20px;
	}
	.small {
		margin-top: 8px;
		font-size: 12px;
	}
	@media (max-width: 900px) {
		.landing,
		.row-tiles {
			grid-template-columns: 1fr;
		}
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
		color: var(--primary);
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
