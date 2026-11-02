<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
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
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import RecommendedPlaces from '$lib/components/RecommendedPlaces.svelte';
	import { searchSurface } from '$lib/stores/searchSurface';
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
	 * within 25 km of it. Place search itself lives in the global box (issue
	 * #85): this page only links to it, prefilled with the `!place` sigil, so
	 * the app has exactly one search interaction. Frame-verified design
	 * (`docs/research/places-local.md` §3, 2026-10-08 addendum): the real the old network
	 * Local landing page had no tabs, just featured/circles/own sections;
	 * our four-tab shape (Discover/Following/Your reviews/Marketplace)
	 * covers the same ground with fediverse-appropriate scope.
	 */
	const searchProvider = $derived($settings.mapsSearchProvider);

	/** Open the global box on this page's own kind, prefilled and focused. */
	function openGlobalSearch(): void {
		searchSurface.open('!place ');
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
	<PageHeader description={$t(I18nTags.places.page_sub)} />

	{#if !searchProvider}
		<EmptyState
			icon="place"
			title={$t(I18nTags.places.no_maps_provider)}
			description={$t(I18nTags.places.no_maps_provider_hint)}
			actionLabel={$t(I18nTags.groups.open_settings)}
			actionHref="/settings/services"
		/>
	{:else}
		<button class="places-search-link" type="button" onclick={openGlobalSearch}>
			<span class="material-symbols-outlined" aria-hidden="true">search</span>
			{$t(I18nTags.places.search_global)}
		</button>

		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.places.loading_places)} />
		{:else if groups.length === 0}
			<EmptyState
				icon="place"
				title={$t(I18nTags.pageCopy.empty_no_places_title)}
				description={$t(I18nTags.places.discover_empty)}
			/>
		{:else}
			<div class="landing">
				<div class="lead">
					<RecommendedPlaces items={recommended} areaName={homeArea?.name ?? null} tileTemplate={$settings.mapsTileTemplate} />
					{#if !homeArea}
						<p class="status-hint small">{$t(I18nTags.places.set_home_area)}</p>
					{/if}
				</div>
				<a class="your-places card-surface card-surface--interactive" href="/places/your-reviews">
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
	.places-search-link {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 16px;
		padding: 6px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--primary);
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
	}
	.places-search-link:hover {
		border-color: var(--primary);
	}
	.places-search-link .material-symbols-outlined {
		font-size: 18px;
	}
	.landing {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
		margin-bottom: 24px;
	}
	/* A card you can open: `.card-surface` owns hairline/radius/fill/rest shadow
	   and the hover lift (#105). */
	.your-places {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px 20px;
		color: var(--text);
		text-decoration: none;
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
	.status-hint {
		color: var(--secondary-text);
	}
</style>
