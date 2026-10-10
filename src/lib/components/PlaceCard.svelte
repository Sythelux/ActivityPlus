<script lang="ts">
	import type { DetectedPlaceLink } from '$lib/api/geolinks';
	import { osmObjectUrl } from '$lib/api/geolinks';
	import { lookupPlace, reverseGeocode, searchPlaces, type PlaceDetails } from '$lib/api/places';
	import { settings } from '$lib/stores/settings';
	import MapEmbed from '$lib/components/MapEmbed.svelte';

	/**
	 * The place card (issue #67 §3 "Rendering in Activity+"): renders a
	 * detected OSM/geo link as name + address + a click-to-load map instead
	 * of a plain link. Resolves against Nominatim (`$lib/api/places`) via the
	 * user's configured Maps search provider; an OSM link's id is used
	 * directly, any other recognised map link is reverse-geocoded onto the
	 * nearest OSM object first, so every source ends up as the same place.
	 *
	 * A bare `📍 text` `'mention'` (no link at all, real example:
	 * `chaos.social/@chch`'s `📍 Lokomov, #Chemnitz`) is resolved with a live
	 * Nominatim text search instead, and is genuinely a guess: the top result
	 * is shown labelled "Possible match", never asserted as confidently as a
	 * real id-based lookup.
	 *
	 * Text-only (no map) when no tile provider is configured, same
	 * "stays usable without one" rule as the Jitsi/Owncast embeds.
	 */
	let { link }: { link: DetectedPlaceLink } = $props();

	const searchProvider = $derived($settings.mapsSearchProvider);
	const tileTemplate = $derived($settings.mapsTileTemplate);

	let place = $state<PlaceDetails | null>(null);
	let loading = $state(true);
	let failed = $state(false);
	const isSoftMatch = $derived(link.kind === 'mention');

	function linkKey(l: DetectedPlaceLink): string {
		switch (l.kind) {
			case 'osm':
				return `osm:${l.osmType}:${l.osmId}`;
			case 'coordinates':
				return `coords:${l.coordinates.latitude}:${l.coordinates.longitude}`;
			case 'mention':
				return `mention:${l.text}`;
		}
	}

	let lastKey: string | null = null;
	$effect(() => {
		const provider = searchProvider;
		if (!provider) {
			loading = false;
			return;
		}
		const key = linkKey(link);
		if (lastKey === key) return;
		lastKey = key;
		loading = true;
		failed = false;
		place = null;

		const resolve = async (): Promise<PlaceDetails | null> => {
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

		resolve()
			.then((result) => {
				place = result;
				failed = result === null;
			})
			.catch(() => {
				failed = true;
			})
			.finally(() => {
				loading = false;
			});
	});

	const osmUrl = $derived(place ? osmObjectUrl({ osmType: place.osmType, osmId: place.osmId }) : null);
	const directionsUrl = $derived(place ? `https://www.openstreetmap.org/directions?to=${place.latitude}%2C${place.longitude}` : null);
</script>

{#if searchProvider}
	<div class="place-card dialog-theme-bg-color" data-no-nav>
		{#if loading}
			<p class="place-hint secondary-read-text-color">Looking up this place…</p>
		{:else if failed || !place}
			<p class="place-hint secondary-read-text-color">Could not look up this place.</p>
		{:else}
			{#if tileTemplate}
				<MapEmbed latitude={place.latitude} longitude={place.longitude} {tileTemplate} label={place.name} />
			{/if}
			<div class="place-info">
				<span class="material-symbols-outlined place-icon" aria-hidden="true">place</span>
				<div class="place-text">
					{#if isSoftMatch}
						<div class="place-soft-badge">Possible match</div>
					{/if}
					<div class="place-name">{place.name}</div>
					{#if place.address}
						<div class="place-address secondary-read-text-color">{place.address}</div>
					{/if}
					<div class="place-links">
						<a href={osmUrl} target="_blank" rel="noopener noreferrer">Open in OSM ↗</a>
						<a href={directionsUrl} target="_blank" rel="noopener noreferrer">Directions ↗</a>
					</div>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	.place-card {
		border-radius: 8px;
		border: 1px solid var(--border-subtle, #e0e0e0);
		overflow: hidden;
		margin-top: 8px;
	}
	.place-hint {
		padding: 10px 12px;
		font-size: 13px;
	}
	.place-info {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 10px 12px;
	}
	.place-icon {
		color: #d23f31;
		font-size: 22px;
		font-variation-settings: 'FILL' 1;
	}
	.place-text {
		min-width: 0;
	}
	.place-name {
		font-weight: 600;
		font-size: 14px;
	}
	.place-soft-badge {
		display: inline-block;
		font-size: 10px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		color: #946200;
		background: #fef7e0;
		border-radius: 3px;
		padding: 1px 5px;
		margin-bottom: 3px;
	}
	.place-address {
		font-size: 13px;
		margin-top: 2px;
	}
	.place-links {
		display: flex;
		gap: 12px;
		margin-top: 6px;
		font-size: 12px;
	}
	.place-links a {
		color: var(--link, #0058bd);
	}
</style>
