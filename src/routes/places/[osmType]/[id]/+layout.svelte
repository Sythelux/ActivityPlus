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

	const state = setPlacePage(new PlacePageState());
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

	$effect(() => {
		if (!browser || !isAuthenticated || !searchProvider || !osmId) return;
		let cancelled = false;
		void state.load(searchProvider, osmType, osmId, () => cancelled);
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{state.place ? `${state.place.name} - ${APP_NAME}` : `${$t(I18nTags.places.title)} - ${APP_NAME}`}</title>
</svelte:head>

<main class="place-page">
	{#if !isAuthenticated}
		<p class="status-hint">Sign in to view this place.</p>
	{:else if !searchProvider}
		<p class="status-hint">{$t(I18nTags.places.no_maps_provider)}</p>
	{:else if state.loading && !state.place}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if state.error}
		<p class="status-hint error">{state.error}</p>
	{:else if state.place}
		<PlaceHeader
			place={state.place}
			cover={state.commons[0] ?? null}
			hours={state.hours}
			tileTemplate={$settings.mapsTileTemplate}
			onWriteReview={() => (state.reviewOpen = true)}
		/>
		<nav class="place-tabs" aria-label={state.place.name}>
			{#each tabs as tab (tab.href)}
				<a class="place-tab" class:active={page.url.pathname === tab.href} href={tab.href}>{tab.label}</a>
			{/each}
		</nav>
		{@render children()}
		<PlaceReviewDialog
			open={state.reviewOpen}
			place={state.place}
			address={state.place.address}
			onclose={() => (state.reviewOpen = false)}
		/>
	{/if}
</main>

<style>
	.place-page {
		max-width: 1090px;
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
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
