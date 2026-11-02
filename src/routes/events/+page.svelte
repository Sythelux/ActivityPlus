<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { compareUpcoming, eventHasEnded } from '$lib/api/events';
	import { scanHomeTimelineForEvents, type EnrichedEvent } from '$lib/api/eventsFeed';
	import EventCard from '$lib/components/EventCard.svelte';
	import EventsGrid from '$lib/components/EventsGrid.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * `/events`: Upcoming (issue #63): events render for every user now,
	 * detected from the home timeline rather than gated on a Mobilizon home
	 * server. Drops any already ended (those live under Past) and sorts by
	 * `startTime` (undated events trail, by post date).
	 */
	let loading = $state(true);
	let error: string | null = $state(null);
	let upcoming = $state<EnrichedEvent[]>([]);

	async function load(): Promise<void> {
		loading = true;
		error = null;
		try {
			const withEvents = await scanHomeTimelineForEvents();
			upcoming = withEvents.filter((e) => !eventHasEnded(e.event)).sort(compareUpcoming);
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
	<title>{$t(I18nTags.events.title)}, {APP_NAME}</title>
</svelte:head>

<main class="events-page">
	<PageHeader description={$t(I18nTags.events.page_sub)} />

	{#if loading}
		<EmptyState tone="loading" title={$t(I18nTags.events.loading)} />
	{:else if error}
		<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} onretry={load} />
	{:else if upcoming.length === 0}
		<EmptyState
			icon="calendar_month"
			title={$t(I18nTags.events.empty_title)}
			description={$t(I18nTags.events.empty_sub)}
		/>
	{:else}
		<EventsGrid>
			{#each upcoming as item (item.status.id)}
				<EventCard status={item.status} />
			{/each}
		</EventsGrid>
	{/if}
</main>
