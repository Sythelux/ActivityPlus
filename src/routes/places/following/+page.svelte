<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { scanHomeTimelineForPlaces, groupPlacePosts } from '$lib/api/placesFeed';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import PlacesLake from '$lib/components/PlacesLake.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** `/places/following`: places shared/reviewed by people you follow (the old network's circles tab, as following). */
	const searchProvider = $derived($settings.mapsSearchProvider);
	let loading = $state(true);
	let groups = $state<ReturnType<typeof groupPlacePosts>>([]);

	$effect(() => {
		if (!browser || !$auth.accessToken) {
			loading = false;
			return;
		}
		scanHomeTimelineForPlaces()
			.then((posts) => {
				groups = groupPlacePosts(posts);
			})
			.catch(() => {})
			.finally(() => {
				loading = false;
			});
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.places.tab_following)} · {$t(I18nTags.places.title)}, {APP_NAME}</title>
</svelte:head>

<main class="places-page">
	<PageHeader description={$t(I18nTags.places.following_sub)} />
	{#if !searchProvider}
		<EmptyState
			icon="place"
			title={$t(I18nTags.places.no_maps_provider)}
			description={$t(I18nTags.places.no_maps_provider_hint)}
			actionLabel={$t(I18nTags.groups.open_settings)}
			actionHref="/settings/services"
		/>
	{:else if loading}
		<EmptyState tone="loading" title={$t(I18nTags.events.loading)} />
	{:else if groups.length === 0}
		<EmptyState
			icon="place"
			title={$t(I18nTags.pageCopy.empty_no_places_title)}
			description={$t(I18nTags.places.following_empty)}
		/>
	{:else}
		<PlacesLake {groups} />
	{/if}
</main>

<style>
	.places-page {
		padding-top: 8px;
	}
</style>
