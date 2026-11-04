<script lang="ts">
	import type { PlaceDetails } from '$lib/api/places';
	import type { CommonsImage } from '$lib/api/commons';
	import type { OpeningHoursSummary } from '$lib/places/hours';
	import { osmObjectUrl } from '$lib/api/geolinks';
	import { placePinLine } from '$lib/api/placeReviews';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { groupCoverGradient } from '$lib/colors';
	import MapEmbed from '$lib/components/MapEmbed.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The mid-2013 place page's header band : one card, two halves. Left: round
	 * picture, name, address, phone, website, category, today's hours, a
	 * (greyed) Follow, and the flat icon row (write review · directions ·
	 * add photo · share · open in OSM). Right: the cover photo on a "merged"
	 * page (0005/0012) or the big map on an unverified one (0004/0009); here
	 * chosen by whether Wikimedia Commons has a picture. The map stays
	 * click-to-load (decision 2026-10-23).
	 */
	let {
		place,
		cover,
		hours,
		tileTemplate,
		onWriteReview
	}: {
		place: PlaceDetails;
		/** Commons lead image; `null` → the map takes the right half. */
		cover: CommonsImage | null;
		hours: OpeningHoursSummary | null;
		tileTemplate: string;
		onWriteReview: () => void;
	} = $props();

	let mapWidth = $state(0);
	let mapHeight = $state(0);

	const osmUrl = $derived(osmObjectUrl(place));
	const directionsUrl = $derived(`https://www.openstreetmap.org/directions?to=${place.latitude}%2C${place.longitude}`);
	const category = $derived(place.type ? place.type.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : null);
	const websiteLabel = $derived(place.website?.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') ?? null);

	/** Share / add-photo both open the real composer with the place's pin line; photos attach there. */
	function compose() {
		composerDraft.set(`${placePinLine({ name: place.name, locality: place.locality })}\n${osmUrl}`);
		composerTrigger.set('topbar-share');
	}
</script>

<section class="place-header card-surface">
	<div class="identity">
		{#if cover}
			<img class="avatar" src={cover.thumbUrl} alt="" />
		{:else}
			<span class="avatar avatar-fallback" style={`background-image:${groupCoverGradient(place.name)}`}>
				<span class="material-symbols-outlined">place</span>
			</span>
		{/if}
		<h1 class="name">{place.name}</h1>
		<div class="facts secondary-read-text-color">
			{#if place.address}<span>{place.address}</span>{/if}
			{#if place.phone}<a href={`tel:${place.phone.replace(/\s+/g, '')}`}>{place.phone}</a>{/if}
			{#if place.website}<a href={place.website} target="_blank" rel="noopener noreferrer">{websiteLabel}</a>{/if}
		</div>
		<div class="facts secondary-read-text-color">
			{#if category}<span>{category}</span>{/if}
			{#if hours}
				<span>
					{#if hours.today.allDay}
						{$t(I18nTags.places.open_24_hours)}
					{:else if hours.today.ranges.length > 0}
						{$t(I18nTags.places.today_hours, { hours: hours.today.ranges.join(', ') })}
					{:else}
						{$t(I18nTags.places.closed_today)}
					{/if}
				</span>
			{:else if place.openingHours}
				<span>{place.openingHours}</span>
			{/if}
		</div>
		<button class="follow-btn" type="button" disabled title={$t(I18nTags.places.follow_unavailable)}>
			{$t(I18nTags.places.follow)}
		</button>
		<div class="actions">
			<button class="icon-btn" type="button" title={$t(I18nTags.places.write_a_review)} aria-label={$t(I18nTags.places.write_a_review)} onclick={onWriteReview}>
				<span class="material-symbols-outlined">edit</span>
			</button>
			<a class="icon-btn" href={directionsUrl} target="_blank" rel="noopener noreferrer" title={$t(I18nTags.places.directions)} aria-label={$t(I18nTags.places.directions)}>
				<span class="material-symbols-outlined">directions</span>
			</a>
			<button class="icon-btn" type="button" title={$t(I18nTags.places.add_photo)} aria-label={$t(I18nTags.places.add_photo)} onclick={compose}>
				<span class="material-symbols-outlined">photo_camera</span>
			</button>
			<button class="icon-btn" type="button" title={$t(I18nTags.places.share_place)} aria-label={$t(I18nTags.places.share_place)} onclick={compose}>
				<span class="material-symbols-outlined">share</span>
			</button>
			<a class="icon-btn" href={osmUrl} target="_blank" rel="noopener noreferrer" title={$t(I18nTags.places.open_osm)} aria-label={$t(I18nTags.places.open_osm)}>
				<span class="material-symbols-outlined">open_in_new</span>
			</a>
		</div>
	</div>

	<div class="right" bind:clientWidth={mapWidth} bind:clientHeight={mapHeight}>
		{#if cover}
			<a class="cover" href={cover.pageUrl} target="_blank" rel="noopener noreferrer" title={cover.title}>
				<img src={cover.thumbUrl} alt="" />
			</a>
		{:else if tileTemplate && mapWidth > 0}
			<MapEmbed
				latitude={place.latitude}
				longitude={place.longitude}
				{tileTemplate}
				width={mapWidth}
				height={mapHeight}
				label={place.name}
			/>
		{/if}
	</div>
</section>

<style>
	/* Chrome is `.card-surface`. The cover band on the right is a real
	   full-bleed image, so the card keeps its own clipping: `overflow: hidden`
	   trims it to the shared 2px corner. */
	.place-header {
		display: grid;
		grid-template-columns: minmax(260px, 1fr) 2fr;
		min-height: 345px;
		overflow: hidden;
	}
	.identity {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 32px 20px 20px;
		text-align: center;
	}
	.avatar {
		width: 80px;
		height: 80px;
		border-radius: 50%;
		object-fit: cover;
	}
	.avatar-fallback {
		display: flex;
		align-items: center;
		justify-content: center;
		background-size: cover;
		/* On a cover image: fixed white in both themes. */
		color: #fff;
	}
	.avatar-fallback .material-symbols-outlined {
		font-size: var(--icon-feature);
	}
	.name {
		margin: 8px 0 2px;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}
	.facts {
		display: flex;
		flex-direction: column;
		font-size: var(--type-small-size);
		line-height: 1.4;
	}
	.facts a {
		color: inherit;
	}
	.follow-btn {
		margin-top: 8px;
		padding: 6px 14px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
	}
	/* Grey, not hidden: there is no place actor to follow yet (places.pub 500s). */
	.follow-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.actions {
		display: flex;
		gap: 4px;
		margin-top: auto;
		padding-top: 16px;
	}
	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: none;
		border-radius: 2px;
		background: none;
		color: var(--secondary-text);
		cursor: pointer;
		text-decoration: none;
	}
	.icon-btn:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
		color: var(--text);
	}
	.icon-btn:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.icon-btn .material-symbols-outlined {
		font-size: var(--icon-standard);
	}
	.right {
		position: relative;
		min-height: 345px;
		background: var(--background);
	}
	.cover,
	.cover img {
		display: block;
		width: 100%;
		height: 100%;
	}
	.cover img {
		position: absolute;
		inset: 0;
		object-fit: cover;
	}
	@media (max-width: 720px) {
		.place-header {
			grid-template-columns: 1fr;
		}
		.right {
			min-height: 220px;
		}
	}
</style>
