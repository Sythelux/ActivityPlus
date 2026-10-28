<script lang="ts">
	import { placeGroupLabel, type PlaceGroup } from '$lib/api/placesFeed';
	import type { PlaceDetails } from '$lib/api/places';
	import { aggregatePlaceScore, reviewDisplayState } from '$lib/api/placeReviews';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * One place in a places lake. Renders at once from the posts (the 📍
	 * line's name) and upgrades when `PlacesLake` has resolved the place;
	 * no lookup per tile on mount (STYLE_GUIDE request budget).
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

<a class="tile" href={href ?? undefined} aria-busy={!place}>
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
	/* A plain content card in the lake (DESIGN.md "Cards / Containers"):
	   white, 1px border, 2px corners, ambient shadow lifting one step on hover. */
	.tile {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		color: var(--text);
		text-decoration: none;
		overflow: hidden;
		transition: box-shadow 150ms cubic-bezier(0.2, 0, 0, 1);
	}
	.tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.16);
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
	.tile-pin {
		color: var(--alternate-text);
		font-size: 28px;
	}
	.tile-body {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 20px 16px;
	}
	.tile-name {
		font-size: 15px;
		font-weight: 700;
	}
	.tile-address {
		font-size: 13px;
	}
	.tile-meta {
		display: flex;
		gap: 8px;
		margin-top: 6px;
		font-size: 12px;
	}
	.tile-score {
		color: var(--primary);
		font-weight: 700;
	}
</style>
