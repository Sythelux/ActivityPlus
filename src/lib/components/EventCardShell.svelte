<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The event card's frame, shared by the two cards that occupy
	 * an Events grid: `EventCard` (built from an event status) and
	 * `EventSummaryCard` (built from a provider's `PublicEventSummary`).
	 *
	 * Both cards used to carry their own header and day tile, which is exactly
	 * how Groups' events drifted to a 36px tile at the top-left of a 140px bare
	 * background while Upcoming/Past had a 44px tile straddling the 140px
	 * header's bottom edge. One frame means the header height, the day-tile
	 * seam, the body padding and the title size are the same on every tab.
	 *
	 * Card chrome is `.card-surface` / `.card-surface--interactive`
	 * (theme.css): 1px `--border-color`, 2px radius, ambient rest
	 * shadow `0 1px 4px rgba(0,0,0,.14)` with the documented hover lift. Only
	 * the card-specific parts (status ribbon, meta lines, actions) are slots.
	 */
	let {
		title,
		href,
		headerStyle,
		dayTile,
		dimmed = false,
		ribbon,
		meta,
		actions
	}: {
		title: string;
		href: string;
		/** Full `background-image` declaration: the event image or a gradient fallback. */
		headerStyle: string;
		dayTile: { month: string; day: string } | null;
		/** Ended events recede rather than disappear. */
		dimmed?: boolean;
		ribbon?: Snippet;
		meta?: Snippet;
		actions?: Snippet;
	} = $props();
</script>

<article class="event-card card-surface card-surface--interactive" class:dimmed>
	<!--
		The ribbon is card content, not part of the header link: rendered inside
		the anchor, its text ("Cancelled") was overwritten by the link's
		`aria-label` and never reached assistive tech. It stays absolutely
		positioned against the card, which is the same box as the header.
	-->
	{@render ribbon?.()}
	<a class="event-header" {href} style={headerStyle} aria-label={title}>
		{#if dayTile}
			<span class="day-tile" aria-hidden="true">
				<span class="day-month">{dayTile.month}</span>
				<span class="day-num">{dayTile.day}</span>
			</span>
		{/if}
	</a>

	<div class="event-body">
		<a class="event-title primary-read-text-color" {href}>{title}</a>
		{@render meta?.()}
		{#if actions}
			<div class="event-actions">{@render actions()}</div>
		{/if}
	</div>
</article>

<style>
	.event-card {
		position: relative; /* the status ribbon is positioned against the card */
		overflow: hidden;
		/* Chrome comes from `.card-surface` / `.card-surface--interactive`
		   (theme.css). */
	}
	.event-card.dimmed {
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
		border-radius: 2px;
		overflow: hidden;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
		background: var(--dialog-bg);
	}
	/* A date decoration in the Events hue: the area owns it, so the
	   month strip reads the same family the Events destination and Menubar tab
	   draw. It is a fill, not an ink: the label on it is white. */
	.day-month {
		background: var(--area-events);
		color: var(--area-on-fill);
		/* Label step (0.75rem). The tile's boxes are fixed by the inherited
		   1.25rem line-height, so this changes the glyph, not the layout. */
		font-size: var(--type-small-size);
		font-weight: 400;
		padding: 2px 0;
		text-align: center;
	}
	.day-num {
		color: var(--text);
		/* 1.25rem: the top text step, and exactly the inherited line box. */
		font-size: var(--type-title-size);
		font-weight: 600;
		padding: 2px 0;
		text-align: center;
	}
	.event-body {
		padding: 22px 14px 14px;
	}
	.event-title {
		display: block;
		/* Section-heading step (0.9375rem): a card title is one. */
		font-size: var(--type-title-size);
		font-weight: 600;
		text-decoration: none;
		margin-bottom: 4px;
	}
	.event-title:hover {
		text-decoration: underline;
	}
	.event-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}
</style>
