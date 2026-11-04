<script lang="ts">
	import type { PlaceDetails } from '$lib/api/places';
	import type { PlaceGroup } from '$lib/api/placesFeed';
	import { aggregatePlaceScore, MAX_STARS } from '$lib/api/placeReviews';
	import { placeCommonsImages, type CommonsImage } from '$lib/api/commons';
	import { reviewBodyText } from '$lib/places/keywords';
	import { groupCoverGradient } from '$lib/colors';
	import MapEmbed from '$lib/components/MapEmbed.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The 2014 Local landing's lead card (a blue band
	 * "Recommended places near {area}", then one featured place (picture,
	 * name, stars + count, a line from a review, a small map) with
	 * previous/next through the ranked places.
	 */
	let {
		items,
		areaName,
		tileTemplate
	}: {
		items: Array<{ group: PlaceGroup; place: PlaceDetails }>;
		areaName: string | null;
		tileTemplate: string;
	} = $props();

	let index = $state(0);
	const current = $derived(items[Math.min(index, items.length - 1)]);
	const score = $derived(
		current ? aggregatePlaceScore(current.group.posts.map((p) => p.review).filter((r): r is number => r !== null)) : null
	);
	const blurb = $derived.by(() => {
		const review = current?.group.posts.find((p) => p.review !== null) ?? current?.group.posts[0];
		if (!review) return '';
		const text = reviewBodyText((review.status.reblog ?? review.status).content)
			.replace(/\s+/g, ' ')
			.replace(/\s*\d(?:[.,]\d)?\s?\/\s?5\s*$/, '')
			.replace(/[★☆]{2,5}/gu, '')
			.replace(/^\s*Review of "[^"]*" \([^)]*\):?\s*/i, '')
			.replace(/^\s*rated [^:]*:\s*[\d.,]+ stars?\s*/i, '')
			.replace(/\s+/g, ' ')
			.trim();
		return text.length > 160 ? `${text.slice(0, 157)}…` : text;
	});

	let photo = $state<CommonsImage | null>(null);
	$effect(() => {
		const place = current?.place;
		photo = null;
		if (!place) return;
		let cancelled = false;
		void placeCommonsImages({ commons: place.commons, wikidata: place.wikidata }, { width: 320, limit: 1 }).then((imgs) => {
			if (!cancelled) photo = imgs[0] ?? null;
		});
		return () => {
			cancelled = true;
		};
	});
</script>

{#if current}
	<section class="recommended card-surface">
		<h2 class="band">
			{areaName ? $t(I18nTags.places.recommended_near, { area: areaName }) : $t(I18nTags.places.recommended)}
		</h2>
		<div class="featured">
			<a class="photo" href={`/places/${current.place.osmType}/${current.place.osmId}`}>
				{#if photo}
					<img src={photo.thumbUrl} alt="" />
				{:else}
					<span class="photo-fallback" style={`background-image:${groupCoverGradient(current.place.name)}`}>
						<span class="material-symbols-outlined">place</span>
					</span>
				{/if}
			</a>
			<div class="text">
				<a class="name" href={`/places/${current.place.osmType}/${current.place.osmId}`}>{current.place.name}</a>
				{#if score}
					<span class="rating">
						<span class="average">{score.average.toFixed(1)}</span>
						<span class="stars" aria-hidden="true">
							{#each Array.from({ length: MAX_STARS }, (_, i) => i + 1) as n (n)}
								<span class="material-symbols-outlined" class:filled={n <= Math.round(score.average)}>star</span>
							{/each}
						</span>
						<span class="count">
							{score.reviewCount === 1 ? $t(I18nTags.places.review_count_one) : $t(I18nTags.places.review_count, { count: score.reviewCount })}
						</span>
					</span>
				{/if}
				{#if blurb}<p class="blurb">“{blurb}”</p>{/if}
				{#if current.place.address}<p class="address">{current.place.address}</p>{/if}
			</div>
			<div class="map">
				{#if tileTemplate}
					<MapEmbed
						latitude={current.place.latitude}
						longitude={current.place.longitude}
						{tileTemplate}
						width={200}
						height={150}
						label={current.place.name}
					/>
				{/if}
			</div>
		</div>
		{#if items.length > 1}
			<div class="pager">
				<button class="pager-btn" type="button" aria-label={$t(I18nTags.places.previous)} disabled={index === 0} onclick={() => (index -= 1)}>
					<span class="material-symbols-outlined">chevron_left</span>
				</button>
				<span class="pager-count">{index + 1} / {items.length}</span>
				<button class="pager-btn" type="button" aria-label={$t(I18nTags.places.next)} disabled={index >= items.length - 1} onclick={() => (index += 1)}>
					<span class="material-symbols-outlined">chevron_right</span>
				</button>
			</div>
		{/if}
	</section>
{/if}

<style>
	.recommended {
		/* Chrome is `.card-surface`; the blue band stays clipped to the
		   2px corner by this card's own `overflow`. */
		overflow: hidden;
	}
	.band {
		margin: 0;
		padding: 14px 20px;
		background: var(--secondary);
		color: var(--alternate-text);
		font-size: var(--type-section-size);
		font-weight: 700;
	}
	.featured {
		display: grid;
		grid-template-columns: 120px 1fr 200px;
		gap: 20px;
		padding: 20px;
		align-items: start;
	}
	.photo {
		display: block;
		width: 120px;
		height: 150px;
		background: var(--background);
	}
	.photo img,
	.photo-fallback {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		background-size: cover;
		/* On a cover image: fixed white in both themes. */
		color: #fff;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.name {
		color: var(--text);
		font-size: var(--type-section-size);
		font-weight: 700;
		text-decoration: none;
	}
	.name:hover {
		text-decoration: underline;
	}
	.rating {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-small-size);
	}
	.average {
		color: var(--warning);
		font-weight: 400;
	}
	.stars {
		display: flex;
		color: var(--warning);
	}
	.stars .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.stars .filled {
		font-variation-settings: 'FILL' 1;
	}
	.count,
	.address {
		color: var(--secondary-text);
	}
	.blurb,
	.address {
		margin: 4px 0 0;
		font-size: var(--type-body-size);
	}
	.blurb {
		color: var(--text);
	}
	.pager {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
		padding: 0 12px 12px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.pager-btn {
		display: inline-flex;
		width: 32px;
		height: 32px;
		align-items: center;
		justify-content: center;
		border: none;
		border-radius: 2px;
		background: none;
		color: var(--text);
		cursor: pointer;
	}
	.pager-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 5%, transparent);
	}
	.pager-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	@media (max-width: 720px) {
		.featured {
			grid-template-columns: 96px 1fr;
		}
		.map {
			display: none;
		}
	}
</style>
