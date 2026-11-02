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
	 * Place page shell `/places/<osmType>/<id>` (issue #67, mid-2013 layout
	 * from `Scripts/.out/frames/local-mid2013-place-page-layouts/`): loads the
	 * place once, renders the header band and the centred About · Posts ·
	 * Photos tabs under it, and hands the loaded state to the tab pages via
	 * context (`$lib/places/placePage.svelte`).
	 */
	let { children }: { children: Snippet } = $props();

	const placeState = setPlacePage(new PlacePageState());
	const osmType = $derived(page.params.osmType as OsmType);
	const osmId = $derived(page.params.id ?? '');
	const base = $derived(`/places/${osmType}/${osmId}`);
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const searchProvider = $derived($settings.mapsSearchProvider);

	const tabs = $derived([
		{ label: $t(I18nTags.places.tab_about), href: base },
		{ label: $t(I18nTags.places.tab_posts), href: `${base}/posts` },
		{ label: $t(I18nTags.places.tab_photos), href: `${base}/photos` }
	]);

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

<main class="place-page">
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
		<nav class="place-tabs" aria-label={placeState.place.name}>
			{#each tabs as tab (tab.href)}
				<a class="place-tab" class:active={page.url.pathname === tab.href} href={tab.href}>{tab.label}</a>
			{/each}
		</nav>
		{@render children()}
		<PlaceReviewDialog
			open={placeState.reviewOpen}
			place={placeState.place}
			address={placeState.place.address}
			onclose={() => (placeState.reviewOpen = false)}
		/>
	{/if}
</main>

<style>
	/* Place detail uses the wide card-lake role (#105). */
	.place-page {
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding: 8px 0 24px;
	}
	.place-tabs {
		display: flex;
		justify-content: center;
		gap: 24px;
		margin: 0 0 20px;
		border: 1px solid var(--border-color);
		border-top: none;
		background: var(--card-bg);
	}
	.place-tab {
		padding: 12px 4px 9px;
		border-bottom: 3px solid transparent;
		color: var(--secondary-text);
		font-size: 13px;
		text-decoration: none;
	}
	.place-tab:hover {
		color: var(--text);
	}
	.place-tab.active {
		border-bottom-color: var(--primary);
		color: var(--text);
		font-weight: 700;
	}
</style>
