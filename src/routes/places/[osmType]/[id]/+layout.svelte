<script lang="ts">
	import type { Snippet } from 'svelte';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { APP_NAME } from '$lib/constants';
	import type { OsmType } from '$lib/api/geolinks';
	import { PlacePageState, setPlacePage } from '$lib/places/placePage.svelte';
	import PlaceHeader from '$lib/components/PlaceHeader.svelte';
	import PlaceReviewDialog from '$lib/components/PlaceReviewDialog.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Place page shell `/places/<osmType>/<id>` (mid-2013 layout): loads the
	 * place once, renders the header band, and hands the loaded state to the
	 * tab pages via context (`$lib/places/placePage.svelte`).
	 *
	 * The About · Posts · Photos panes are the Menubar's tab set, not a second
	 * tab bar here: a place detail is an identity page and
	 * follows the profile precedent, so the page keeps the identity band and
	 * the root layout names the panes above it.
	 */
	let { children }: { children: Snippet } = $props();

	const placeState = setPlacePage(new PlacePageState());
	const osmType = $derived(page.params.osmType as OsmType);
	const osmId = $derived(page.params.id ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const searchProvider = $derived($settings.mapsSearchProvider);

	/**
	 * Retry bumps this tick so the effect re-runs the same place load, and the
	 * effect's cleanup cancels any load still in flight (including one for a
	 * place the user has since navigated away from).
	 */
	let retryTick = $state(0);

	$effect(() => {
		void retryTick;
		if (!browser || !isAuthenticated || !searchProvider || !osmId) return;
		let cancelled = false;
		void placeState.load(searchProvider, osmType, osmId, () => cancelled);
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{placeState.place ? `${placeState.place.name} - ${APP_NAME}` : `${$t(I18nTags.places.title)} - ${APP_NAME}`}</title>
</svelte:head>

<div class="page-frame page-frame--lake page-frame--tight place-page">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.common.sign_in_to_view)} />
	{:else if !searchProvider}
		<EmptyState
			icon="place"
			title={$t(I18nTags.places.no_maps_provider)}
			description={$t(I18nTags.places.no_maps_provider_hint)}
			actionLabel={$t(I18nTags.groups.open_settings)}
			actionHref="/settings/services"
		/>
	{:else if placeState.loading && !placeState.place}
		<EmptyState tone="loading" title={$t(I18nTags.events.loading)} />
	{:else if placeState.error}
		<EmptyState
			tone="error"
			title={$t(I18nTags.common.error)}
			description={placeState.error}
			onretry={() => retryTick++}
		/>
	{:else if placeState.place}
		<PlaceHeader
			place={placeState.place}
			cover={placeState.commons[0] ?? null}
			hours={placeState.hours}
			tileTemplate={$settings.mapsTileTemplate}
			onWriteReview={() => (placeState.reviewOpen = true)}
		/>
		<div class="place-panes">
			{@render children()}
		</div>
		<PlaceReviewDialog
			open={placeState.reviewOpen}
			place={placeState.place}
			address={placeState.place.address}
			onclose={() => (placeState.reviewOpen = false)}
		/>
	{/if}
</div>

<style>
	/* Place detail is a lake page; the frame supplies the measure and the 8px
	   first step. The bottom step belongs to the place's own band. */
	.place-page {
		padding-bottom: 24px;
	}
	/* The identity band → panes step the deleted tab bar used to supply. */
	.place-panes {
		padding-top: 20px;
	}
</style>
