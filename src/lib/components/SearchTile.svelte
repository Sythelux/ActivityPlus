<script lang="ts">
	import { sanitizeHtml } from '$lib/sanitize';
	import { groupCoverGradient } from '$lib/colors';
	import { eventDayTile, eventDetailHref } from '$lib/api/events';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import type { SearchResult } from '$lib/search/types';

	/**
	 * One hit in a search lake (issue #78, spec: wiki `Search.md`).
	 *
	 * The Places tile generalised: a 96px cover band carrying one per-kind
	 * treatment, then title, optional subtitle and an optional meta row. Posts
	 * are the one exception: they render as `StatusCard` in the same lake,
	 * because a post's meaning is its content rather than a cover image.
	 */
	let { result }: { result: SearchResult } = $props();

	const href = $derived.by(() => {
		switch (result.kind) {
			case 'person':
				return `/accounts/${encodeURIComponent(result.account.acct)}`;
			case 'tag':
				return `/tags/${encodeURIComponent(result.tag.name)}`;
			case 'place':
				return `/places/${result.place.osmType}/${result.place.osmId}`;
			case 'group':
				return result.account
					? `/groups/${encodeURIComponent(result.account.id)}`
					: '/groups/suggested';
			case 'event':
				return eventDetailHref(result.event);
			default:
				return null;
		}
	});

	const title = $derived.by(() => {
		switch (result.kind) {
			case 'person':
				return result.account.display_name || result.account.username;
			case 'tag':
				return `#${result.tag.name}`;
			case 'place':
				return result.place.name;
			case 'group':
				return result.group.name;
			case 'event':
				return result.event.title;
			default:
				return '';
		}
	});

	const subtitle = $derived.by(() => {
		switch (result.kind) {
			case 'person':
				return `@${result.account.acct}`;
			case 'place':
				return result.place.locality;
			case 'group':
				return `@${result.group.acct}`;
			case 'event':
				return result.event.beginsOn;
			default:
				return null;
		}
	});

	const meta = $derived.by(() => {
		switch (result.kind) {
			case 'tag':
				return result.tag.history?.[0]?.uses ? String(result.tag.history[0].uses) : null;
			case 'group':
				return result.group.followers_count ? String(result.group.followers_count) : null;
			default:
				return null;
		}
	});

	const coverStyle = $derived.by(() => {
		if (result.kind === 'person') {
			return result.account.avatar
				? `background-image:url('${result.account.avatar}')`
				: `background-image:${groupCoverGradient(result.account.acct)}`;
		}
		if (result.kind === 'group') {
			return result.group.header
				? `background-image:url('${result.group.header}')`
				: `background-image:${groupCoverGradient(result.group.name)}`;
		}
		if (result.kind === 'event' && result.event.image) {
			return `background-image:url('${result.event.image}')`;
		}
		return `background-image:${groupCoverGradient(title)}`;
	});

	/** The event's month/day block ("JUL" / "12"), when it has a date. */
	const dayTile = $derived(
		result.kind === 'event' ? eventDayTile({ startTime: result.event.beginsOn }) : null
	);

	const glyph = $derived.by(() => {
		switch (result.kind) {
			case 'person':
				return 'person';
			case 'tag':
				return 'tag';
			case 'event':
				return 'calendar_month';
			case 'place':
				return 'place';
			case 'group':
				return 'group';
			default:
				return 'search';
		}
	});
</script>

<a class="tile" {href} title={title}>
	<span class="tile-cover" style={coverStyle}>
		{#if dayTile}
			<span class="tile-day" aria-hidden="true">
				<span class="tile-day-month">{dayTile.month}</span>
				<span class="tile-day-number">{dayTile.day}</span>
			</span>
		{/if}
		<span class="material-symbols-outlined tile-glyph" aria-hidden="true">{glyph}</span>
	</span>
	<span class="tile-body">
		<span class="tile-title">{title}</span>
		{#if subtitle}
			<span class="tile-subtitle secondary-read-text-color">{subtitle}</span>
		{/if}
		{#if meta}
			<span class="tile-meta secondary-read-text-color">{meta}</span>
		{/if}
	</span>
</a>

<style>
	/* Shared card tokens: 1px border, 2px corners, ambient shadow lifting one
	   step on hover (STYLE_GUIDE "Card tokens"). */
	.tile {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		color: var(--text);
		text-decoration: none;
		overflow: hidden;
		transition: box-shadow 150ms cubic-bezier(0.2, 0, 0, 1);
	}
	.tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.16);
	}
	.tile:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.tile-cover {
		display: flex;
		align-items: flex-end;
		height: 96px;
		padding: 12px 20px;
		background-size: cover;
		background-position: center;
	}
	.tile-day {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 4px 8px;
		border-radius: 2px;
		background: var(--card-bg);
		color: var(--text);
		line-height: 1.1;
	}
	.tile-day-month {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.04em;
		color: var(--secondary-text);
	}
	.tile-day-number {
		font-size: 18px;
		font-weight: 700;
	}
	.tile-glyph {
		margin-left: auto;
		color: var(--alternate-text);
		font-size: 28px;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
	}
	.tile-body {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 20px 16px;
		min-width: 0;
	}
	.tile-title {
		font-size: 15px;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tile-subtitle {
		font-size: 13px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tile-meta {
		margin-top: 6px;
		font-size: 12px;
	}
</style>
