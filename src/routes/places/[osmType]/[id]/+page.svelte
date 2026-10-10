<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { APP_NAME } from '$lib/constants';
	import { settings } from '$lib/stores/settings';
	import { lookupPlace, type PlaceDetails } from '$lib/api/places';
	import type { OsmType } from '$lib/api/geolinks';
	import { placeLinkKey, scanPlaceReviewTag, scanHomeTimelineForPlaces, type PlacePost } from '$lib/api/placesFeed';
	import { aggregatePlaceScore, aggregateAspectBreakdown, reviewDisplayState } from '$lib/api/placeReviews';
	import MapEmbed from '$lib/components/MapEmbed.svelte';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Place detail page `/places/<osmType>/<id>` (issue #67 §3 "Place page").
	 * Header card, the Zagat-style score card (per-aspect breakdown once
	 * there's a shared vocabulary across reviews, a single overall number
	 * otherwise, the two score-badge variants frame-confirmed in
	 * `Ref/the old network Local - official addendum/`), then posts mentioning the
	 * place. Posts are merged from the `#PlaceReview` tag timeline and a few
	 * home-timeline pages, deduped by status id, people you follow first
	 * (`docs/research/places-local.md` §3's "Sources for the posts").
	 */
	const osmType = $derived(page.params.osmType as OsmType);
	const osmId = $derived(page.params.id ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const searchProvider = $derived($settings.mapsSearchProvider);
	const tileTemplate = $derived($settings.mapsTileTemplate);

	let place = $state<PlaceDetails | null>(null);
	let posts = $state<PlacePost[]>([]);
	let loading = $state(true);
	let error: string | null = $state(null);

	$effect(() => {
		if (!browser || !isAuthenticated || !searchProvider || !osmId) return;

		let cancelled = false;
		loading = true;
		error = null;

		const key = `${osmType}:${osmId}`;
		const targetKey = `osm:${key}`;

		Promise.all([
			lookupPlace(searchProvider, { osmType, osmId }),
			scanHomeTimelineForPlaces()
				.then((home) => home.map((p) => ({ ...p, followed: true })))
				.catch(() => []),
			scanPlaceReviewTag()
				.then((tagged) => tagged.map((p) => ({ ...p, followed: false })))
				.catch(() => [])
		])
			.then(([details, home, tagged]) => {
				if (cancelled) return;
				if (!details) {
					error = 'This place could not be found.';
					return;
				}
				place = details;
				const seen = new Set<string>();
				const merged: Array<PlacePost & { followed: boolean }> = [];
				for (const post of [...home, ...tagged]) {
					if (placeLinkKey(post.link) !== targetKey || seen.has(post.status.id)) continue;
					seen.add(post.status.id);
					merged.push(post);
				}
				merged.sort((a, b) => {
					if (a.followed !== b.followed) return a.followed ? -1 : 1;
					return new Date(b.status.created_at).getTime() - new Date(a.status.created_at).getTime();
				});
				posts = merged;
			})
			.catch((e: unknown) => {
				if (!cancelled) error = e instanceof Error ? e.message : 'Could not load this place.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	const reviews = $derived(posts.map((p) => p.review).filter((r): r is NonNullable<typeof r> => r !== null));
	const overall = $derived(aggregatePlaceScore(reviews));
	const breakdown = $derived(aggregateAspectBreakdown(reviews));
	const displayState = $derived(reviewDisplayState(overall?.reviewCount ?? 0));
	const showBreakdown = $derived(displayState === 'scored' && breakdown.length > 1);
</script>

<svelte:head>
	<title>{place ? `${place.name} - ${APP_NAME}` : `${$t(I18nTags.places.title)} - ${APP_NAME}`}</title>
</svelte:head>

<main class="place-detail">
	{#if !isAuthenticated}
		<p class="status-hint">Sign in to view this place.</p>
	{:else if !searchProvider}
		<p class="status-hint">{$t(I18nTags.places.no_maps_provider)}</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if place}
		<div class="header-card dialog-theme-bg-color">
			{#if tileTemplate}
				<MapEmbed latitude={place.latitude} longitude={place.longitude} {tileTemplate} width={640} height={220} label={place.name} />
			{/if}
			<div class="header-info">
				<h1 class="place-name">{place.name}</h1>
				{#if place.address}
					<p class="place-address secondary-read-text-color">{place.address}</p>
				{/if}
				<a
					class="osm-link"
					href={`https://www.openstreetmap.org/${place.osmType}/${place.osmId}`}
					target="_blank"
					rel="noopener noreferrer"
				>
					{$t(I18nTags.places.open_osm)}
				</a>
			</div>
		</div>

		<div class="score-card dialog-theme-bg-color">
			{#if displayState === 'none'}
				<p class="score-empty secondary-read-text-color">{$t(I18nTags.places.no_reviews)}</p>
			{:else if displayState === 'few'}
				<p class="score-empty secondary-read-text-color">{$t(I18nTags.places.few_reviews)}</p>
			{:else if showBreakdown}
				<div class="score-columns">
					{#each breakdown as aspect (aspect.label)}
						<div class="score-column">
							<span class="score-value">{aspect.score}</span>
							<span class="score-label">{aspect.label.toUpperCase()}</span>
						</div>
					{/each}
				</div>
			{:else if overall}
				<div class="score-overall">
					<span class="score-value">{overall.score}</span>
					<span class="score-label">OVERALL</span>
				</div>
			{/if}
			{#if overall}
				<p class="score-count secondary-read-text-color">{$t(I18nTags.places.review_count, { count: overall.reviewCount })}</p>
			{/if}
		</div>

		<section class="posts-section">
			{#each posts as post (post.status.id)}
				<StatusCard status={post.status} />
			{/each}
		</section>
	{/if}
</main>

<style>
	.place-detail {
		max-width: 680px;
		margin: 0 auto;
		padding: 20px;
	}
	.header-card {
		border-radius: 8px;
		border: 1px solid var(--border-subtle, #e0e0e0);
		overflow: hidden;
		margin-bottom: 16px;
	}
	.header-info {
		padding: 16px;
	}
	.place-name {
		margin: 0;
		font-size: 22px;
		font-weight: 700;
	}
	.place-address {
		margin: 4px 0 0;
		font-size: 14px;
	}
	.osm-link {
		display: inline-block;
		margin-top: 8px;
		color: var(--link, #0058bd);
		font-size: 13px;
	}
	.score-card {
		border-radius: 8px;
		border: 1px solid var(--border-subtle, #e0e0e0);
		padding: 16px;
		margin-bottom: 16px;
		text-align: center;
	}
	.score-empty {
		margin: 0;
		font-size: 14px;
	}
	.score-columns {
		display: flex;
		justify-content: center;
		gap: 24px;
	}
	.score-overall {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.score-column {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.score-value {
		font-size: 28px;
		font-weight: 700;
		color: #d23f31;
	}
	.score-label {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.04em;
		color: var(--secondary-text);
	}
	.score-count {
		margin: 8px 0 0;
		font-size: 12px;
	}
	.posts-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
