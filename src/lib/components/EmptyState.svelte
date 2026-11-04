<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** The title's rank. The panel defaults to `h2`. */
	type HeadingLevel = 2 | 3 | 4;

	/**
	 * Why there is nothing to show. `empty` is the settled "no data" panel
	 * every existing call site uses; `error` adds a retry action only when
	 * `onretry` is supplied (a retry that cannot retry is worse than none);
	 * `signedOut` links to `/login`; `loading` is one quiet line, with no
	 * icon, heading or action, because the repo's loading convention is a
	 * plain sentence, never a spinner (see `motion.ts`).
	 */
	type Tone = 'empty' | 'error' | 'signedOut' | 'loading';

	/**
	 * The one "nothing here yet" panel: a centred Material icon,
	 * a heading, one line of description and an optional action.
	 *
	 * Except in the `loading` tone (one quiet line, no icon or heading), the
	 * title renders as a real heading so it can be reached with heading
	 * navigation; `level` picks the rank and defaults to `2`, and a call site
	 * that already sits under its own heading passes the next one down.
	 *
	 * `compact` is the widget and popover variant. `tone` lets the same panel
	 * render the empty, error, signed-out and loading moments, so one
	 * "nothing to show" state no longer looks different depending on why it
	 * happened. `RateLimitNotice` keeps its own tile/toast roles: a
	 * rate-limit bail-out is not an empty state.
	 */
	let {
		icon = '',
		title,
		description = '',
		tone = 'empty',
		onretry,
		actionLabel = '',
		actionHref = '',
		compact = false,
		level = 2,
		children
	}: {
		/** Material glyph; error and signed-out panels default to their own. */
		icon?: string;
		title: string;
		description?: string;
		/** Why the panel is showing; `empty` keeps the settled no-data panel. */
		tone?: Tone;
		/** Retry action for `tone="error"`; without it no action renders. */
		onretry?: () => void;
		/** Optional single next step. */
		actionLabel?: string;
		actionHref?: string;
		/** Smaller footprint for widgets and popovers. */
		compact?: boolean;
		/** Heading rank for the title; `2` unless the page already sits under an `h2`. */
		level?: HeadingLevel;
		/** Extra actions below the description, when one link is not enough. */
		children?: Snippet;
	} = $props();

	/** Error and signed-out panels carry their own glyph; loading has none. */
	const glyph = $derived(
		icon || (tone === 'error' ? 'error_outline' : tone === 'signedOut' ? 'lock' : '')
	);
	/** Signing out is the silent link to the one sign-in route the app has. */
	const href = $derived(tone === 'signedOut' ? actionHref || '/login' : actionHref);
	const label = $derived(
		actionLabel ||
			(tone === 'error'
				? $t(I18nTags.common.retry)
				: tone === 'signedOut'
					? $t(I18nTags.common.sign_in)
					: '')
	);
</script>

<div class="empty-state" class:compact class:error={tone === 'error'}>
	{#if tone === 'loading'}
		<p class="empty-loading secondary-read-text-color">{title}</p>
	{:else}
		{#if glyph}
			<span class="empty-icon" aria-hidden="true">{glyph}</span>
		{/if}
		<svelte:element
			this={`h${level}`}
			class="empty-text primary-read-text-color"
		>{title}</svelte:element>
		{#if description}
			<p class="empty-sub secondary-read-text-color">{description}</p>
		{/if}
		{#if tone === 'error'}
			{#if onretry}
				<button class="empty-action" type="button" onclick={onretry}>{label}</button>
			{/if}
		{:else if href && label}
			<a class="empty-action" {href}>{label}</a>
		{/if}
		{#if children}
			<div class="empty-actions">{@render children()}</div>
		{/if}
	{/if}
</div>

<style>
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 48px 24px;
		text-align: center;
	}
	/*
	 * The glyph takes the Material Symbols face straight from
	 * `static/fonts/fonts.css` and sets its own size, rather than carrying the
	 * stylesheet's `.material-symbols-outlined` class, whose `--icon-standard`
	 * default would have to be out-ranked. `--icon-empty` is the documented
	 * `icon-empty` step, and follows the reader's font size like
	 * every other step.
	 */
	.empty-icon {
		font-family: 'Material Symbols Outlined';
		font-size: var(--icon-empty);
		line-height: 1;
		color: var(--disabled);
		margin-bottom: 16px;
	}
	/*
	 * The title takes the section-heading step: an empty state's heading ranks
	 * with a panel title, not with a page's single display title, and the
	 * 1.25rem line height it already inherits is that step's own.
	 */
	.empty-text {
		font-size: var(--type-section-size);
		font-weight: 700;
		margin: 0;
	}
	.empty-sub {
		font-size: var(--type-small-size);
		margin: 8px 0 0;
		max-width: 480px;
	}
	.empty-action {
		margin-top: 16px;
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--primary);
		/* A retry is the same action as an action link, so both share one box. */
		display: inline-block;
		padding: 0;
		border: none;
		background: none;
		font-family: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	/* Loading is one quiet line: no icon, heading or action. */
	.empty-loading {
		margin: 0;
		font-size: var(--type-button-size);
	}
	/* An error keeps the red cue the plain `.status-hint.error` line had. */
	.empty-state.error .empty-icon,
	.empty-state.error .empty-sub {
		color: var(--error);
	}
	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 16px;
		margin-top: 16px;
		font-size: var(--type-button-size);
		font-weight: 600;
	}
	.empty-actions :global(a) {
		color: var(--primary);
	}

	.empty-state.compact {
		padding: 20px 12px;
	}
	.compact .empty-icon {
		font-size: var(--icon-feature);
		margin-bottom: 8px;
	}
	.compact .empty-text {
		font-size: var(--type-button-size);
	}
	.compact .empty-sub {
		font-size: var(--type-small-size);
		margin-top: 4px;
	}
	.compact .empty-action,
	.compact .empty-actions {
		margin-top: 10px;
		font-size: var(--type-body-size);
	}
	.compact .empty-loading {
		font-size: var(--type-body-size);
	}
</style>
