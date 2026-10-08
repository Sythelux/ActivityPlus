<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { comparePast, eventHasEnded } from '$lib/api/events';
	import { scanHomeTimelineForEvents, type EnrichedEvent } from '$lib/api/eventsFeed';
	import EventCard from '$lib/components/EventCard.svelte';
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

<main class="events-page">
	{#if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if error}
		<p class="status-hint">{error}</p>
	{:else if past.length === 0}
		<div class="empty-state">
			<span class="material-icons empty-icon">event_busy</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.events.past_empty)}</p>
		</div>
	{:else}
		<div class="events-grid">
			{#each past as item (item.status.id)}
				<EventCard status={item.status} />
			{/each}
		</div>
	{/if}
</main>

<style>
	.events-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 20px;
	}
	.events-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 16px;
	}
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 48px 24px;
		text-align: center;
	}
	.empty-icon {
		font-size: 64px;
		color: var(--disabled);
		margin-bottom: 16px;
	}
	.empty-text {
		font-size: 16px;
		font-weight: 600;
		margin: 0;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
