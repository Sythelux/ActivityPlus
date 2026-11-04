<script lang="ts">
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		eventDayTile,
		formatEventTimeRange,
		eventHasEnded,
		eventRsvpAction,
		eventHost,
		type FediEvent
	} from '$lib/api/events';
	import { fediEventToIcs } from '$lib/api/ics';
	import { interestedEvents } from '$lib/stores/interestedEvents';
	import { groupCoverGradient } from '$lib/colors';
	import { sanitizeHtml } from '$lib/sanitize';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The event detail page's presentational core, shared by both
	 * `/events/[uri]` (resolves the home server's copy of the status via
	 * search) and `/events/[host]/[uuid]` (fetches straight from a Mobilizon
	 * instance's public GraphQL API via the event-provider facade). Both
	 * routes do their own loading/error handling and hand this component a
	 * resolved `FediEvent` plus whatever comments it could find, never
	 * network code of its own beyond posting a reply.
	 */
	let {
		event,
		uri,
		statusId = null,
		descendants = [],
		onRefresh
	}: {
		event: FediEvent;
		/** The event's stable uri (ICS UID, Interested-store key, RSVP fallback link). */
		uri: string;
		/** The home server's status id for this event, when one was resolved (enables replying). */
		statusId?: string | null;
		descendants?: Entity.Status[];
		/** Called after a reply posts, so the loader can refresh the thread. */
		onRefresh?: () => void;
	} = $props();

	let replyOpen = $state(false);
	let replyTarget = $state<Entity.Status | null>(null);

	const dayTile = $derived(eventDayTile(event));
	const timeRange = $derived(formatEventTimeRange(event));
	const ended = $derived(eventHasEnded(event));
	const rsvp = $derived(eventRsvpAction(event));
	const host = $derived(eventHost(event));
	const headerStyle = $derived(
		event.image ? `background-image:url('${event.image}')` : `background-image:${groupCoverGradient(event.name)}`
	);
	const icsHref = $derived.by(() => {
		const ics = fediEventToIcs(event, uri);
		return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null;
	});
	const isInterested = $derived($interestedEvents.some((e) => e.uri === uri));

	function toggleInterested() {
		interestedEvents.toggle({
			uri,
			statusId: statusId ?? uri,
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

	function openReply(targetStatus: Entity.Status) {
		replyTarget = targetStatus;
		replyOpen = true;
	}

	function replyMentions(targetStatus: Entity.Status): string[] {
		const currentUserId = $auth.currentUserAccount?.id;
		const mentions: string[] = [];
		const pushAcct = (acctName: string) => {
			const bare = acctName.replace(/^@/, '');
			if (!mentions.includes(bare)) mentions.push(bare);
		};
		pushAcct(targetStatus.account.acct);
		for (const mention of targetStatus.mentions) {
			if (mention.id === targetStatus.account.id) continue;
			if (currentUserId && mention.id === currentUserId) continue;
			pushAcct(mention.acct);
		}
		return mentions;
	}
</script>

<div class="event-header" style={headerStyle}>
	{#if dayTile}
		<span class="day-tile">
			<span class="day-month">{dayTile.month}</span>
			<span class="day-num">{dayTile.day}</span>
		</span>
	{/if}
	<h1 class="event-title">{event.name}</h1>
</div>

<div class="info-block dialog-theme-bg-color">
	{#if event.status === 'CANCELLED'}
		<p class="cancelled-banner">{$t(I18nTags.events.cancelled)}</p>
	{:else if ended}
		<p class="ended-banner">{$t(I18nTags.events.ended)}</p>
	{/if}
	{#if timeRange}
		<p class="info-row"><span class="material-symbols-outlined meta-icon">schedule</span>{timeRange}</p>
	{/if}
	<p class="info-row">
		{#if event.isOnline}
			<span class="material-symbols-outlined meta-icon">videocam</span>{$t(I18nTags.events.online)}
		{:else if event.location?.address || event.location?.name}
			<span class="material-symbols-outlined meta-icon">place</span>
			<a
				class="map-link"
				href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(event.location.address ?? event.location.name ?? '')}`}
				target="_blank"
				rel="noopener noreferrer"
			>
				{event.location.address ?? event.location.name}
			</a>
		{/if}
	</p>
	{#if event.hostName}
		<p class="info-row secondary-read-text-color">{$t(I18nTags.events.created_by, { name: event.hostName })}</p>
	{/if}

	<div class="rsvp-bar">
		{#if event.participantCount !== null}
			<span class="going-count">
				{$t(I18nTags.events.going_count, { count: event.participantCount })}
				{#if event.maximumAttendeeCapacity !== null}
					· {event.remainingAttendeeCapacity ?? 0}/{event.maximumAttendeeCapacity}
				{/if}
			</span>
		{/if}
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
		<button type="button" class="event-action interested-toggle" class:active={isInterested} onclick={toggleInterested}>
			{$t(isInterested ? I18nTags.events.interested_added : I18nTags.events.interested)}
		</button>
	</div>
</div>

{#if event.description}
	<section class="description-block">
		<h2 class="section-label">{$t(I18nTags.events.detail_description)}</h2>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html sanitizeHtml(event.description)}
	</section>
{/if}

{#if event.commentsEnabled}
	<section class="thread-block">
		<p class="thread-label secondary-read-text-color">
			{$t(I18nTags.events.detail_comments)} ({descendants.length})
		</p>
		{#if !statusId}
			<p class="status-hint">{$t(I18nTags.events.open_original, { host })}</p>
		{/if}
		{#each descendants as descendant (descendant.id)}
			<StatusCard status={descendant} detailMode onreply={openReply} />
		{/each}
	</section>
{/if}

<ComposeDialog
	open={replyOpen}
	in_reply_to_id={replyTarget?.id}
	presetMentions={replyTarget ? replyMentions(replyTarget) : []}
	onclose={() => (replyOpen = false)}
	onposted={() => onRefresh?.()}
/>

<style>
	.event-header {
		position: relative;
		height: 220px;
		border-radius: 2px 2px 0 0;
		background-size: cover;
		background-position: center;
		display: flex;
		align-items: flex-end;
		padding: 16px;
		box-sizing: border-box;
	}
	.event-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: #fff;
		text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
	}
	.day-tile {
		position: absolute;
		top: 16px;
		left: 16px;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 48px;
		border-radius: 2px;
		overflow: hidden;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
		background: var(--dialog-bg);
	}
	/* Date decoration in the Events hue; it was neutral only while
	   Events had no hue of its own. */
	.day-month {
		background: var(--area-events);
		color: var(--area-on-fill);
		font-size: var(--type-meta-size);
		font-weight: 400;
		padding: 2px 0;
		text-align: center;
	}
	.day-num {
		color: var(--text);
		font-size: var(--type-title-size);
		font-weight: 600;
		padding: 2px 0;
		text-align: center;
	}
	.info-block {
		border-radius: 0 0 2px 2px;
		padding: 16px;
		border: 1px solid var(--border-color);
		border-top: none;
		margin-bottom: 16px;
	}
	.info-row {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 6px 0;
		font-size: var(--type-button-size);
	}
	.meta-icon {
		font-size: var(--icon-nav);
	}
	.map-link {
		color: var(--primary);
	}
	.cancelled-banner {
		color: var(--error);
		font-weight: 400;
		margin: 0 0 8px;
	}
	.ended-banner {
		color: var(--secondary-text);
		font-weight: 400;
		margin: 0 0 8px;
	}
	.rsvp-bar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 12px;
	}
	.going-count {
		font-size: var(--type-meta-size);
		font-weight: 400;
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
		background: transparent;
		cursor: pointer;
		font-family: inherit;
	}
	.event-action.primary {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--alternate-text);
	}
	.event-action.disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.event-action.interested-toggle.active {
		background: color-mix(in srgb, var(--warning) 18%, var(--dialog-bg));
		border-color: var(--warning);
	}
	.description-block {
		margin-bottom: 16px;
		/* running copy: the prose measure */
		max-inline-size: var(--measure-prose);
	}
	.section-label {
		font-size: var(--type-section-size);
		font-weight: 700;
		margin: 0 0 8px;
	}
	.thread-block {
		margin-bottom: 16px;
	}
	.thread-label {
		font-size: var(--type-body-size);
		margin: 0 0 8px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
