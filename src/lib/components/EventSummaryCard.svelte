<script lang="ts">
	import { eventDayTile, eventDetailHref, formatEventTimeRange } from '$lib/api/events';
	import type { PublicEventSummary } from '$lib/api/eventProviders/types';
	import { groupCoverGradient } from '$lib/colors';
	import EventCardShell from './EventCardShell.svelte';

	/**
	 * A provider's public event listing row (`PublicEventSummary`) as a card
	 *. Groups' events used to render a bare 140px background tile
	 * with the title in white on top: four narrow tiles at the 1080px Events
	 * measure, no time, and a different day tile from the Upcoming/Past cards.
	 * It now uses the same `EventCardShell` as `EventCard`, so the two grids
	 * share header height, day-tile position, body padding and title size.
	 *
	 * A summary has no status, participants, location or RSVP, and the status
	 * API does not apply here, so the card shows only what the summary really
	 * carries: image (or the group gradient fallback), day tile, title and time
	 * range. The provider domain stays the section heading above the grid rather
	 * than repeating on every card.
	 */
	let { event }: { event: PublicEventSummary } = $props();

	/** `PublicEventSummary` carries exactly the fields the date helpers read. */
	const dateLike = $derived({ startTime: event.beginsOn, endTime: event.endsOn, timezone: null });
	const dayTile = $derived(eventDayTile(dateLike));
	const timeRange = $derived(formatEventTimeRange(dateLike));
	const href = $derived(eventDetailHref(event));
	const headerStyle = $derived(
		event.image ? `background-image:url('${event.image}')` : `background-image:${groupCoverGradient(event.title)}`
	);
</script>

<EventCardShell title={event.title} {href} {headerStyle} {dayTile}>
	{#snippet meta()}
		{#if timeRange}
			<p class="event-meta secondary-read-text-color">{timeRange}</p>
		{/if}
	{/snippet}
</EventCardShell>

<style>
	.event-meta {
		margin: 2px 0;
		font-size: var(--type-meta-size);
	}
</style>
