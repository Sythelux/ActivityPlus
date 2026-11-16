<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { page } from '$app/state';
	import { lists } from '$lib/stores/lists';
	import CatchUpRoute from '$lib/components/CatchUpRoute.svelte';
	import TimelineWaterfall from '$lib/components/TimelineWaterfall.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	// List tabs and `/lists` rows point here; the management view lives at
	// `/lists/[id]/manage`. This page is only the list's timeline.
	const listId = $derived(page.params.id ?? '');
	// The shell loads the lists once for the menubar, so the title is free.
	const listTitle = $derived($lists.find((list) => list.id === listId)?.title ?? '');
</script>

<svelte:head>
	<title>
		{listTitle ? `${listTitle} - ${APP_NAME}` : `${$t(I18nTags.lists.title)} - ${APP_NAME}`}
	</title>
</svelte:head>

<CatchUpRoute scope={`list:${listId}`} label={listTitle}>
	{#snippet live()}
		<TimelineWaterfall
			kind="list"
			{listId}
			description={$t(I18nTags.pageCopy.lists_timeline_sub)}
		/>
	{/snippet}
</CatchUpRoute>
