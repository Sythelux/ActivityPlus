<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { interestedEvents, type InterestedEvent } from '$lib/stores/interestedEvents';
	import { formatEventTimeRange, eventDayTile, eventDetailHref, type FediEvent } from '$lib/api/events';
	import { bulkEventsToIcs } from '$lib/api/ics';
	import { groupCoverGradient } from '$lib/colors';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * "Your events": the local ★ Interested list only; Mastodon
	 * has no real join/leave without a linked Mobilizon account, so
	 * this tab is honest about being browser-only ("Only saved
	 * in Activity+"). Each entry already carries what it needs (name,
	 * start/end, image) from when it was starred, no re-fetch required.
	 */

	/** `InterestedEvent` carries only the display fields `FediEvent`'s date helpers need. */
	function asFediEventLike(entry: InterestedEvent): Pick<FediEvent, 'startTime' | 'endTime' | 'timezone'> {
		return { startTime: entry.startTime, endTime: entry.endTime, timezone: null };
	}

	const bulkIcsHref = $derived.by(() => {
		const entries = $interestedEvents
			.filter((e) => e.startTime)
			.map((e) => ({
				event: {
					uri: e.uri,
					software: 'mobilizon' as const,
					enriched: false,
					name: e.name,
					description: '',
					image: e.image,
					startTime: e.startTime,
					endTime: e.endTime,
					timezone: null,
					location: null,
					isOnline: false,
					status: null,
					joinMode: null,
					externalParticipationUrl: null,
					participantCount: null,
					maximumAttendeeCapacity: null,
					remainingAttendeeCapacity: null,
					category: null,
					commentsEnabled: true,
					hostName: null
				} satisfies FediEvent,
				statusUri: e.uri
			}));
		const ics = bulkEventsToIcs(entries);
		return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null;
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.events.tab_your_events)} · {$t(I18nTags.events.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--grid">
	<PageHeader description={$t(I18nTags.pageCopy.events_your_events_sub)} />

	{#if $interestedEvents.length === 0}
		<EmptyState
			icon="star_outline"
			title={$t(I18nTags.pageCopy.empty_no_saved_events_title)}
			description={$t(I18nTags.events.your_events_empty)}
		/>
	{:else}
		{#if bulkIcsHref}
			<div class="bulk-export">
				<a class="event-action" href={bulkIcsHref} download="activity-plus-events.ics">{$t(I18nTags.events.add_calendar)}</a>
			</div>
		{/if}
		<ul class="your-events-list">
			{#each $interestedEvents as entry (entry.uri)}
				{@const dayTile = eventDayTile(asFediEventLike(entry) as FediEvent)}
				{@const href = eventDetailHref(entry)}
				<li class="your-event-row">
					<a
						class="row-thumb"
						{href}
						aria-label={entry.name}
						style={entry.image ? `background-image:url('${entry.image}')` : `background-image:${groupCoverGradient(entry.name)}`}
					></a>
					<div class="row-body">
						<a class="row-title primary-read-text-color" {href}>{entry.name}</a>
						{#if dayTile}
							<p class="row-meta secondary-read-text-color">{formatEventTimeRange(asFediEventLike(entry) as FediEvent)}</p>
						{/if}
					</div>
					<button
						type="button"
						class="row-remove"
						onclick={() => interestedEvents.remove(entry.uri)}
						title={$t(I18nTags.events.interested_note)}
						aria-label={$t(I18nTags.events.interested_added)}
					>
						<span class="material-symbols-outlined" aria-hidden="true">close</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.bulk-export {
		margin-bottom: 16px;
	}
	.event-action {
		display: inline-flex;
		align-items: center;
		padding: 6px 12px;
		border-radius: 2px;
		border: 1px solid var(--track);
		font-size: var(--type-button-size);
		font-weight: 600;
		text-decoration: none;
		color: var(--text);
	}
	.your-events-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.your-event-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
	}
	.row-thumb {
		width: 56px;
		height: 56px;
		border-radius: 2px;
		flex-shrink: 0;
		background-size: cover;
		background-position: center;
	}
	.row-body {
		flex: 1;
		min-width: 0;
	}
	.row-title {
		display: block;
		font-weight: 400;
		text-decoration: none;
	}
	.row-title:hover {
		text-decoration: underline;
	}
	.row-meta {
		margin: 2px 0 0;
		font-size: var(--type-meta-size);
	}
	.row-remove {
		background: none;
		border: none;
		cursor: pointer;
		color: var(--secondary-text);
		padding: 4px;
	}
</style>
