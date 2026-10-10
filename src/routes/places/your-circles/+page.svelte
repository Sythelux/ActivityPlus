<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { scanHomeTimelineForPlaces, groupPlacePosts } from '$lib/api/placesFeed';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** `/places/your-circles`, places shared/reviewed by people you follow (the old network's "Your circles" tab). */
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
	<title>{$t(I18nTags.places.tab_your_circles)} · {$t(I18nTags.places.title)}, {APP_NAME}</title>
</svelte:head>

<main class="places-page">
	{#if !searchProvider}
		<p class="status-hint">{$t(I18nTags.places.no_maps_provider)}</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if groups.length === 0}
		<p class="status-hint">{$t(I18nTags.places.your_circles_empty)}</p>
	{:else}
		<div class="places-grid">
			{#each groups as group (group.key)}
				<PlaceTile {group} />
			{/each}
		</div>
	{/if}
</main>

<style>
	.places-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 20px;
	}
	.places-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 12px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
