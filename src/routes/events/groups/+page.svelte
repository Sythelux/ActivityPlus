<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { discoverProviderEvents, type ProviderEventsResult } from '$lib/api/eventProviders';
	import EventsGrid from '$lib/components/EventsGrid.svelte';
	import EventSummaryCard from '$lib/components/EventSummaryCard.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * "Groups' events" (issue #63 follow-up): public events listed straight
	 * from the user's event-server providers (Settings → "Event servers"),
	 * via the event-provider facade (`discoverProviderEvents`); no following
	 * required, unlike the "Upcoming" tab's home-timeline scan. Mobilizon-only
	 * for now; a non-Mobilizon provider domain shows its own honest error
	 * rather than a silent empty list.
	 *
	 * Each row is a `PublicEventSummary`, not a status: the cards are
	 * `EventSummaryCard` on the shared `EventsGrid`, so this tab reflows like
	 * Upcoming and Past (issue #105).
	 */
	let loading = $state(true);
	let results = $state<ProviderEventsResult[]>([]);

	async function load(): Promise<void> {
		loading = true;
		try {
			results = await discoverProviderEvents($settings.eventProviders);
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (!browser || !$auth.accessToken) {
			loading = false;
			return;
		}
		void load();
	});

	const providers = $derived($settings.eventProviders);
</script>

<svelte:head>
	<title>{$t(I18nTags.events.tab_groups_events)} · {$t(I18nTags.events.title)}, {APP_NAME}</title>
</svelte:head>

<main class="events-page">
	<PageHeader description={$t(I18nTags.pageCopy.events_groups_sub)} />

	{#if providers.length === 0}
		<EmptyState
			icon="domain"
			title={$t(I18nTags.pageCopy.empty_no_group_events_title)}
			description={$t(I18nTags.events.groups_events_empty)}
			actionLabel={$t(I18nTags.groups.open_settings)}
			actionHref="/settings/services"
		/>
	{:else if loading}
		<EmptyState tone="loading" title={$t(I18nTags.events.loading)} />
	{:else}
		{#each results as result (result.domain)}
			<section class="provider-section">
				<h2 class="provider-heading">{result.domain}</h2>
				{#if result.error}
					<p class="status-hint">{result.error}</p>
				{:else}
					<EventsGrid>
						{#each result.events as summary (summary.uuid)}
							<EventSummaryCard event={summary} />
						{/each}
					</EventsGrid>
				{/if}
			</section>
		{/each}
	{/if}
</main>

<style>
	.provider-section {
		margin-bottom: 24px;
	}
	.provider-heading {
		font-size: 16px;
		font-weight: 600;
		margin: 0 0 8px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
