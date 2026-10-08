<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { compareUpcoming, eventHasEnded } from '$lib/api/events';
	import { scanHomeTimelineForEvents, type EnrichedEvent } from '$lib/api/eventsFeed';
	import EventCard from '$lib/components/EventCard.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * `/events`, Upcoming (issue #63): events render for every user now,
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
	<header class="page-header">
		<h1 class="page-title">{$t(I18nTags.events.title)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.events.page_sub)}</p>
	</header>

	{#if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if error}
		<p class="status-hint">{error}</p>
	{:else if upcoming.length === 0}
		<div class="empty-state">
			<span class="material-icons empty-icon">calendar_month</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.events.empty_title)}</p>
			<p class="empty-sub secondary-read-text-color">{$t(I18nTags.events.empty_sub)}</p>
		</div>
	{:else}
		<div class="events-grid">
			{#each upcoming as item (item.status.id)}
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
	.page-header {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: 24px;
		font-weight: 600;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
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
	.empty-sub {
		font-size: 14px;
		margin: 8px 0 0;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
