<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { discoverProviderEvents, type ProviderEventsResult } from '$lib/api/eventProviders';
	import { eventDayTile, eventDetailHref } from '$lib/api/events';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * "Groups' events" (issue #63 follow-up): public events listed straight
	 * from the user's event-server providers (Settings → "Event servers"),
	 * via the event-provider facade (`discoverProviderEvents`); no following
	 * required, unlike the "Upcoming" tab's home-timeline scan. Mobilizon-only
	 * for now; a non-Mobilizon provider domain shows its own honest error
	 * rather than a silent empty list.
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
	{#if providers.length === 0}
		<div class="empty-state">
			<span class="material-icons empty-icon">domain</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.events.groups_events_empty)}</p>
			<a class="settings-link" href="/settings/services">{$t(I18nTags.settings.event_providers)} →</a>
		</div>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else}
		{#each results as result (result.domain)}
			<section class="provider-section">
				<h2 class="provider-heading">{result.domain}</h2>
				{#if result.error}
					<p class="status-hint">{result.error}</p>
				{:else}
					<div class="events-grid">
						{#each result.events as summary (summary.uuid)}
							{@const dayTile = eventDayTile({ startTime: summary.beginsOn })}
							{@const href = eventDetailHref(summary)}
							<a
								class="tile"
								{href}
								style={summary.image ? `background-image:url('${summary.image}')` : `background-image:${groupCoverGradient(summary.title)}`}
							>
								{#if dayTile}
									<span class="day-tile">
										<span class="day-month">{dayTile.month}</span>
										<span class="day-num">{dayTile.day}</span>
									</span>
								{/if}
								<span class="tile-title">{summary.title}</span>
							</a>
						{/each}
					</div>
				{/if}
			</section>
		{/each}
	{/if}
</main>

<style>
	.events-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 20px;
	}
	.provider-section {
		margin-bottom: 24px;
	}
	.provider-heading {
		font-size: 16px;
		font-weight: 600;
		margin: 0 0 8px;
	}
	.events-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 12px;
	}
	.tile {
		position: relative;
		height: 140px;
		border-radius: 8px;
		overflow: hidden;
		background-size: cover;
		background-position: center;
		display: flex;
		align-items: flex-end;
		padding: 10px;
		box-sizing: border-box;
		text-decoration: none;
	}
	.tile-title {
		color: #fff;
		font-weight: 600;
		font-size: 14px;
		text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
	}
	.day-tile {
		position: absolute;
		top: 8px;
		left: 8px;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 36px;
		border-radius: 4px;
		overflow: hidden;
		background: #fff;
	}
	.day-month {
		background: #d23f31;
		color: #fff;
		font-size: 9px;
		font-weight: 700;
		text-align: center;
	}
	.day-num {
		color: #1b1c1c;
		font-size: 14px;
		font-weight: 600;
		text-align: center;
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
	.settings-link {
		margin-top: 8px;
		color: var(--link, #0058bd);
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
