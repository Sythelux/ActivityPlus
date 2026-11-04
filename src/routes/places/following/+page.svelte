<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { scanHomeTimelineForPlaces, groupPlacePosts } from '$lib/api/placesFeed';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import PlaceTile from '$lib/components/PlaceTile.svelte';
	import { PlaceResolver } from '$lib/places/placeResolver.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** `/places/following`: places shared/reviewed by people you follow (the 2013 circles tab, as following). */
	const searchProvider = $derived($settings.mapsSearchProvider);
	/** Resolves each tile's place as it nears the viewport (request budget). */
	const places = new PlaceResolver();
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

<div class="page-frame page-frame--tight">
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
		<MasonryGrid
			itemCount={groups.length}
			fit="waterfall"
			maxColumns={columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode)}
		>
			{#each groups as group (group.key)}
				<div class="masonry-item" use:places.whenVisible={group}>
					<PlaceTile {group} place={places.resolved[group.key] ?? null} />
				</div>
			{/each}
		</MasonryGrid>
	{/if}
</div>

