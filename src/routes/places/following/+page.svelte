<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { scanHomeTimelineForPlaces, groupPlacePosts } from '$lib/api/placesFeed';
	import PlacesHeader from '$lib/components/PlacesHeader.svelte';
	import PlacesLake from '$lib/components/PlacesLake.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** `/places/following`, places shared/reviewed by people you follow (the old network's circles tab, as following). */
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
	<PlacesHeader title={$t(I18nTags.places.tab_following)} sub={$t(I18nTags.places.following_sub)} />
	{#if !searchProvider}
		<p class="status-hint">{$t(I18nTags.places.no_maps_provider)}</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if groups.length === 0}
		<p class="status-hint">{$t(I18nTags.places.following_empty)}</p>
	{:else}
		<PlacesLake {groups} />
	{/if}
</main>

<style>
	.places-page {
		padding-top: 8px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
