<script lang="ts">
	import { placeGroupLabel, type PlaceGroup } from '$lib/api/placesFeed';
	import type { PlaceDetails } from '$lib/api/places';
	import { aggregatePlaceScore, reviewDisplayState } from '$lib/api/placeReviews';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * One place tile. Renders at once from the posts (the 📍 line's name) and
	 * upgrades when `PlaceResolver` has resolved the place; no lookup per tile
	 * on mount (STYLE_GUIDE request budget). The page packs it into the shared
	 * `MasonryGrid`.
	 */
	let { group, place = null }: { group: PlaceGroup; place?: PlaceDetails | null } = $props();

	const name = $derived(place?.name ?? placeGroupLabel(group) ?? '…');
	const score = $derived(aggregatePlaceScore(group.posts.map((p) => p.review).filter((r): r is number => r !== null)));
	const displayState = $derived(reviewDisplayState(score?.reviewCount ?? 0));
	const href = $derived(
		place
			? `/places/${place.osmType}/${place.osmId}`
			: group.link.kind === 'osm'
				? `/places/${group.link.osmType}/${group.link.osmId}`
				: null
	);
</script>

<a class="tile card-surface card-surface--interactive" href={href ?? undefined} aria-busy={!place}>
		<span class="tile-cover" style={`background-image:${groupCoverGradient(name)}`}>
			<span class="material-symbols-outlined tile-pin" aria-hidden="true">place</span>
		</span>
		<span class="tile-body">
			<span class="tile-name">{name}</span>
			{#if place?.address}
				<span class="tile-address secondary-read-text-color">{place.address}</span>
			{/if}
			<span class="tile-meta secondary-read-text-color">
				{#if displayState === 'scored' && score}
					<span class="tile-score">{$t(I18nTags.places.score_stars, { score: score.average.toFixed(1) })}</span>
				{:else if displayState === 'few'}
					<span>{$t(I18nTags.places.few_reviews)}</span>
				{/if}
				{#if score}
					<span>{score.reviewCount === 1 ? $t(I18nTags.places.review_count_one) : $t(I18nTags.places.review_count, { count: score.reviewCount })}</span>
				{/if}
			</span>
		</span>
</a>

<style>
	/* A plain content card in the lake: the
	   chrome is `.card-surface` / `.card-surface--interactive` in theme.css;
	   this rule keeps the tile's own layout and its link/cover behaviour. */
	.tile {
		display: flex;
		flex-direction: column;
		color: var(--text);
		text-decoration: none;
		overflow: hidden;
	}
	.tile:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.tile-cover {
		display: flex;
		align-items: flex-end;
		height: 96px;
		padding: 12px 20px;
		background-size: cover;
		background-position: center;
	}
	/* On a cover photo: fixed white in both themes, like every other on-image
	   overlay. */
	.tile-pin {
		color: #fff;
		font-size: var(--icon-hero);
	}
	.tile-body {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 20px 16px;
	}
	.tile-name {
		font-size: var(--type-title-size);
		font-weight: 600;
	}
	.tile-address {
		font-size: var(--type-small-size);
	}
	.tile-meta {
		display: flex;
		gap: 8px;
		margin-top: 6px;
		font-size: var(--type-meta-size);
	}
	.tile-score {
		color: var(--primary);
		font-weight: 400;
	}
</style>
