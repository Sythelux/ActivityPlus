<script lang="ts">
	import type { PlaceGroup } from '$lib/api/placesFeed';
	import { lookupPlace, reverseGeocode, searchPlaces, type PlaceDetails } from '$lib/api/places';
	import { aggregatePlaceScore, reviewDisplayState } from '$lib/api/placeReviews';
	import { settings } from '$lib/stores/settings';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let { group }: { group: PlaceGroup } = $props();

	const searchProvider = $derived($settings.mapsSearchProvider);
	let place = $state<PlaceDetails | null>(null);

	let lastKey: string | null = null;
	$effect(() => {
		const provider = searchProvider;
		if (!provider || lastKey === group.key) return;
		lastKey = group.key;
		const resolve = async (): Promise<PlaceDetails | null> => {
			const link = group.link;
			if (link.kind === 'osm') {
				return lookupPlace(provider, { osmType: link.osmType, osmId: link.osmId });
			}
			if (link.kind === 'coordinates') {
				const nearest = await reverseGeocode(provider, link.coordinates.latitude, link.coordinates.longitude);
				return nearest ? lookupPlace(provider, { osmType: nearest.osmType, osmId: nearest.osmId }) : null;
			}
			const [top] = await searchPlaces(provider, link.text.replace(/#/g, ''), 1);
			return top ? lookupPlace(provider, { osmType: top.osmType, osmId: top.osmId }) : null;
		};
		resolve().then((result) => {
			place = result;
		});
	});

	const score = $derived(aggregatePlaceScore(group.posts.map((p) => p.review).filter((r) => r !== null)));
	const displayState = $derived(reviewDisplayState(score?.reviewCount ?? 0));
	const href = $derived(place ? `/places/${place.osmType}/${place.osmId}` : null);
</script>

{#if place && href}
	<a class="tile" {href} style={`background-image:${groupCoverGradient(place.name)}`}>
		<span class="tile-name">{place.name}</span>
		{#if place.address}
			<span class="tile-address">{place.address}</span>
		{/if}
		{#if displayState === 'scored' && score}
			<span class="tile-score">{$t(I18nTags.places.score_out_of_30, { score: score.score })}</span>
		{:else if displayState === 'few'}
			<span class="tile-score few">{$t(I18nTags.places.few_reviews)}</span>
		{/if}
	</a>
{/if}

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px;
		border-radius: 8px;
		background-size: cover;
		background-position: center;
		text-decoration: none;
		min-height: 90px;
		justify-content: flex-end;
		color: #fff;
	}
	.tile-name {
		font-weight: 700;
		font-size: 14px;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
	}
	.tile-address {
		font-size: 12px;
		opacity: 0.9;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
	}
	.tile-score {
		align-self: flex-start;
		margin-top: 4px;
		font-size: 11px;
		font-weight: 700;
		background: #d23f31;
		color: #fff;
		padding: 2px 6px;
		border-radius: 3px;
	}
	.tile-score.few {
		background: rgba(0, 0, 0, 0.5);
	}
</style>
