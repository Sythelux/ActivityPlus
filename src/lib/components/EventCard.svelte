<script lang="ts">
	import type { Entity } from 'megalodon';
	import {
		detectEventStatus,
		enrichEvent,
		eventFromStatus,
		eventDayTile,
		formatEventTimeRange,
		eventHasEnded,
		eventRsvpAction,
		eventHost,
		eventDetailHref,
		type FediEvent
	} from '$lib/api/events';
	import { fediEventToIcs } from '$lib/api/ics';
	import { interestedEvents } from '$lib/stores/interestedEvents';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The event card rendered in place of a plain `StatusCard` for a detected
	 * event status (issue #63). Content-only, built from the research doc's
	 * design and the real the old network frames in `Ref/the old network Events - third-party/`
	 * (era caveat: those frames inform the *event content* layout only, not
	 * page chrome; Activity+ keeps its own Topbar/Menubar).
	 */
	let { status }: { status: Entity.Status } = $props();

	const target = $derived(status.reblog ?? status);
	const software = $derived(detectEventStatus(target));

	// Progressive enhancement: render the free (no-network) reduced card at
	// once, swap in the enriched version when (if) it resolves. Matches the
	// "detect → enrich → fallback" layering in the research doc: a slow or
	// CORS-less origin must never block the card from rendering.
	let enriched = $state<FediEvent | null>(null);
	const event = $derived.by((): FediEvent | null => {
		if (!software) return null;
		if (enriched && enriched.uri === target.uri) return enriched;
		return eventFromStatus(target, software);
	});

	let lastUri: string | null = null;
	$effect(() => {
		const sw = software;
		const uri = target.uri;
		if (!sw || !uri || lastUri === uri) return;
		lastUri = uri;
		enrichEvent(target, sw)
			.then((result) => {
				if (lastUri === uri) enriched = result;
			})
			.catch(() => {
				/* eventFromStatus fallback already rendering */
			});
	});

	const dayTile = $derived(event ? eventDayTile(event) : null);
	const timeRange = $derived(event ? formatEventTimeRange(event) : '');
	const ended = $derived(event ? eventHasEnded(event) : false);
	const cancelled = $derived(event?.status === 'CANCELLED');
	const rsvp = $derived(event ? eventRsvpAction(event) : null);
	const host = $derived(event ? eventHost(event) : '');
	const detailHref = $derived(event ? eventDetailHref(event) : '');
	const headerStyle = $derived(
		event?.image ? `background-image:url('${event.image}')` : `background-image:${groupCoverGradient(event?.name ?? target.uri)}`
	);
	const icsHref = $derived.by(() => {
		if (!event) return null;
		const ics = fediEventToIcs(event, target.uri);
		return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null;
	});
	const isInterested = $derived(target.uri ? $interestedEvents.some((e) => e.uri === target.uri) : false);

	function toggleInterested() {
		if (!event || !target.uri) return;
		interestedEvents.toggle({
			uri: target.uri,
			statusId: target.id,
			software: event.software,
			name: event.name,
			startTime: event.startTime,
			endTime: event.endTime,
			image: event.image
		});
	}

	function rsvpLabel(action: { kind: string }): string {
		switch (action.kind) {
			case 'register':
				return $t(I18nTags.events.rsvp_register);
			case 'request':
				return $t(I18nTags.events.rsvp_request);
			case 'invite_only':
				return $t(I18nTags.events.rsvp_invite_only);
			default:
				return $t(I18nTags.events.rsvp_participate, { host });
		}
	}
</script>

{#if event}
	<div class="event-card dialog-theme-bg-color" class:ended>
		<a class="event-header" href={detailHref} style={headerStyle}>
			{#if cancelled}
				<span class="ribbon">{$t(I18nTags.events.cancelled)}</span>
			{:else if ended}
				<span class="ribbon ended-ribbon">{$t(I18nTags.events.ended)}</span>
			{/if}
			{#if dayTile}
				<span class="day-tile">
					<span class="day-month">{dayTile.month}</span>
					<span class="day-num">{dayTile.day}</span>
				</span>
			{/if}
		</a>

		<div class="event-body">
			<a class="event-title primary-read-text-color" href={detailHref}>{event.name}</a>
			{#if timeRange}
				<p class="event-meta secondary-read-text-color">{timeRange}</p>
			{/if}
			<p class="event-meta secondary-read-text-color">
				{#if event.isOnline}
					<span class="material-symbols-outlined meta-icon">videocam</span>{$t(I18nTags.events.online)}
				{:else if event.location?.address || event.location?.name}
					<span class="material-symbols-outlined meta-icon">place</span>{event.location.address ?? event.location.name}
				{/if}
			</p>
			{#if event.hostName}
				<p class="event-meta secondary-read-text-color">{$t(I18nTags.events.created_by, { name: event.hostName })}</p>
			{/if}
			{#if event.participantCount !== null}
				<p class="event-going secondary-read-text-color">{$t(I18nTags.events.going_count, { count: event.participantCount })}</p>
			{/if}

			<div class="event-actions">
				{#if rsvp}
					{#if rsvp.href}
						<a class="event-action primary" href={rsvp.href} target="_blank" rel="noopener noreferrer">{rsvpLabel(rsvp)}</a>
					{:else}
						<span class="event-action disabled">{rsvpLabel(rsvp)}</span>
					{/if}
				{/if}
				{#if icsHref}
					<a class="event-action" href={icsHref} download="{event.name}.ics">{$t(I18nTags.events.add_calendar)}</a>
				{/if}
				<button
					type="button"
					class="event-action interested-toggle"
					class:active={isInterested}
					onclick={toggleInterested}
					title={$t(I18nTags.events.interested_note)}
				>
					{$t(isInterested ? I18nTags.events.interested_added : I18nTags.events.interested)}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.event-card {
		border-radius: 8px;
		overflow: hidden;
		border: 1px solid var(--border-subtle, #e0e0e0);
	}
	.event-card.ended {
		opacity: 0.65;
	}
	.event-header {
		display: block;
		position: relative;
		height: 140px;
		background-size: cover;
		background-position: center;
	}
	.day-tile {
		position: absolute;
		left: 12px;
		bottom: -16px;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 44px;
		border-radius: 4px;
		overflow: hidden;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
		background: #fff;
	}
	.day-month {
		background: #d23f31;
		color: #fff;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.04em;
		padding: 2px 0;
		text-align: center;
	}
	.day-num {
		color: #1b1c1c;
		font-size: 18px;
		font-weight: 600;
		padding: 2px 0;
		text-align: center;
	}
	.ribbon {
		position: absolute;
		top: 10px;
		right: -28px;
		background: #d23f31;
		color: #fff;
		font-size: 11px;
		font-weight: 700;
		padding: 3px 32px;
		transform: rotate(35deg);
	}
	.ended-ribbon {
		background: #5f6368;
	}
	.event-body {
		padding: 22px 14px 14px;
	}
	.event-title {
		display: block;
		font-size: 16px;
		font-weight: 600;
		text-decoration: none;
		margin-bottom: 4px;
	}
	.event-title:hover {
		text-decoration: underline;
	}
	.event-meta {
		margin: 2px 0;
		font-size: 13px;
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.meta-icon {
		font-size: 16px;
	}
	.event-going {
		margin: 6px 0 0;
		font-size: 13px;
		font-weight: 600;
	}
	.event-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}
	.event-action {
		display: inline-flex;
		align-items: center;
		padding: 6px 12px;
		border-radius: 2px;
		border: 1px solid var(--border-subtle, #c2c6d5);
		font-size: 12px;
		font-weight: 600;
		text-decoration: none;
		color: var(--text);
		background: transparent;
		cursor: pointer;
		font-family: inherit;
	}
	.event-action.primary {
		background: #0058bd;
		border-color: #0058bd;
		color: #fff;
	}
	.event-action.disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.event-action.interested-toggle.active {
		background: #fef7e0;
		border-color: #f9ab00;
	}
</style>
