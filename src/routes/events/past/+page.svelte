<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { comparePast, eventHasEnded } from '$lib/api/events';
	import { scanHomeTimelineForEvents, type EnrichedEvent } from '$lib/api/eventsFeed';
	import EventCard from '$lib/components/EventCard.svelte';
	import EventsGrid from '$lib/components/EventsGrid.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let loading = $state(true);
	let error: string | null = $state(null);
	let past = $state<EnrichedEvent[]>([]);

	async function load(): Promise<void> {
		loading = true;
		error = null;
		try {
			const withEvents = await scanHomeTimelineForEvents();
			past = withEvents.filter((e) => eventHasEnded(e.event)).sort(comparePast);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not load events.';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (!browser) return;
		if (!$auth.accessToken) {
			loading = false;
			return;
		}
		void load();
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.events.tab_past)} · {$t(I18nTags.events.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--grid">
	<PageHeader description={$t(I18nTags.pageCopy.events_past_sub)} />

	{#if loading}
		<EmptyState tone="loading" title={$t(I18nTags.events.loading)} />
	{:else if error}
		<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} onretry={load} />
	{:else if past.length === 0}
		<EmptyState
			icon="event_busy"
			title={$t(I18nTags.pageCopy.empty_no_past_events_title)}
			description={$t(I18nTags.events.past_empty)}
		/>
	{:else}
		<EventsGrid>
			{#each past as item (item.status.id)}
				<EventCard status={item.status} />
			{/each}
		</EventsGrid>
	{/if}
</div>
