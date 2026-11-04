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
	import { matchesQuery, searchHaystack } from '$lib/search/liveFilter';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import RecommendedPlaces from '$lib/components/RecommendedPlaces.svelte';
	import AreaFilter from '$lib/components/AreaFilter.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * `/places`: Discover, the 2014 Local landing:
	 * "Recommended places near {home area}", a "Your places" card and
	 * category rows. Places come from `#PlaceReview`, your Following scan
	 * (home + direct conversations) and your own posts, grouped by place,
	 * ranked by review count × average, resolved in rank order (Nominatim
	 * paces itself at 1 req/s, cached 24h) and, with a home area set, kept
	 * within 25 km of it. Searching the whole planet stays the global box's job, so
	 * the page carries the *area's* filter instead, the
	 * strip's magnifier narrows the places it already resolved. The
	 * original Local landing page had no tabs, just featured/circles/own sections; our
	 * four-tab shape (Discover/Following/Your reviews/Marketplace) covers the
	 * same ground with fediverse-appropriate scope.
	 */
	const searchProvider = $derived($settings.mapsSearchProvider);

	const RADIUS_KM = 25;
	const MAX_RESOLVE = 18;
	const ROW_SIZE = 3;

	let loading = $state(true);
	let groups = $state<PlaceGroup[]>([]);
	let ownReviewCount = $state(0);
	let resolved = $state<Record<string, PlaceDetails | null>>({});
	let expanded = $state<Partial<Record<PlaceCategory, boolean>>>({});

	// The area's filter: the strip's magnifier opens the row, and
	// this page narrows the places it already resolved from it.
	let query = $state('');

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
	const categoryLabel: Record<PlaceCategory, string> = {
		food: I18nTags.places.category_food,
		culture: I18nTags.places.category_culture,
		outdoors: I18nTags.places.category_outdoors,
		sports: I18nTags.places.category_sports,
		shopping: I18nTags.places.category_shopping,
		other: I18nTags.places.category_other
	};

	/**
	 * Every place the page resolved, narrowed by the strip's filter row. The
	 * haystack is the place's name, its address and locality, its OSM category
	 * and type (`restaurant`, `cafe`, the words a place's own data carries) and
	 * the category row's label, so typing what the row says finds its tiles too.
	 */
	function matchesFilter(item: { group: PlaceGroup; place: PlaceDetails }): boolean {
		const term = query.trim();
		if (!term) return true;
		const category = placeCategory(item.place.category, item.place.type);
		return matchesQuery(
			searchHaystack(
				item.place.name,
				item.place.address,
				item.place.locality,
				item.place.category,
				item.place.type,
				$t(categoryLabel[category])
			),
			term
		);
	}

	const matching = $derived(nearby.filter(matchesFilter));
	const recommended = $derived(matching.filter(({ group }) => group.posts.some((p) => p.review !== null)).slice(0, 8));
	const rows = $derived(
		CATEGORY_ORDER.map((category) => ({
			category,
			items: matching.filter(({ place }) => placeCategory(place.category, place.type) === category)
		})).filter((row) => row.items.length > 0)
	);
</script>

<svelte:head>
	<title>{$t(I18nTags.places.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--tight">
	<PageHeader description={$t(I18nTags.places.page_sub)} />

	<!-- The one filter row: opened by the strip's magnifier, above what it
	     narrows. Searching the whole planet is the Topbar box's job. It renders
	     before the provider check too, so the strip's action always opens a
	     surface instead of doing nothing on a first run. -->
	<AreaFilter area="places" bind:query />

	{#if !searchProvider}
		<EmptyState
			icon="place"
			title={$t(I18nTags.places.no_maps_provider)}
			description={$t(I18nTags.places.no_maps_provider_hint)}
			actionLabel={$t(I18nTags.groups.open_settings)}
			actionHref="/settings/services"
		/>
	{:else}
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

			{#if query.trim() && matching.length === 0}
				<Notice tone="info" placement="inline">
					{$t(I18nTags.places.no_matches, { term: query.trim() })}
				</Notice>
			{/if}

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
</div>

<style>
	.landing {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
		margin-bottom: 24px;
	}
	/* A card you can open: `.card-surface` owns hairline/radius/fill/rest shadow
	   and the hover lift. */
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
		font-size: var(--type-meta-size);
		color: var(--secondary-text);
	}
	.card-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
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
		font-size: var(--type-body-size);
		cursor: pointer;
	}
	.row-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 20px;
	}
	.small {
		margin-top: 8px;
		font-size: var(--type-small-size);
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
