<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Notice: shared base for every status notice so they can't drift apart.
	 *
	 * Grown out of the 2013-style floating "N new posts" pill (NewPostsNotice)
	 * and the inline yellow rate-limit tile (RateLimitNotice). Two axes:
	 *
	 * - `placement`: `floating` is fixed just below the top bar, centered
	 *   (the 2013 toast spot); `inline` sits in the page flow as a tile.
	 * - `tone`: maps to a theme token (--primary, --warning, …). Floating
	 *   notices fill with the tone; inline tiles get a tone left border on a
	 *   light tint.
	 *
	 * Passing `onclick` renders the whole notice as a button (NewPostsNotice).
	 * `action` is a trailing slot for a separate control (Undo, Retry).
	 * Auto-dismiss/queueing for toasts is the caller's job for now.
	 */
	type Tone = 'primary' | 'info' | 'success' | 'warning' | 'error';

	let {
		tone = 'info',
		placement = 'inline',
		onclick,
		label,
		icon,
		action,
		children
	}: {
		/** Theme color token the notice is tinted with. */
		tone?: Tone;
		/** `floating` = fixed pill under the top bar; `inline` = tile in flow. */
		placement?: 'inline' | 'floating';
		/** Makes the whole notice clickable. */
		onclick?: () => void;
		/** Accessible label/tooltip (used for clickable notices). */
		label?: string;
		/** Leading icon. */
		icon?: Snippet;
		/** Trailing control, e.g. an Undo button. */
		action?: Snippet;
		children: Snippet;
	} = $props();

	// Errors and warnings interrupt; everything else is polite.
	const role = $derived(tone === 'error' ? 'alert' : 'status');
</script>

{#snippet body()}
	{#if icon}<span class="notice-icon" aria-hidden="true">{@render icon()}</span>{/if}
	<span class="notice-text">{@render children()}</span>
	{#if action}<span class="notice-action">{@render action()}</span>{/if}
{/snippet}

{#if onclick}
	<button
		type="button"
		class="notice {placement} tone-{tone}"
		{onclick}
		aria-label={label}
		title={label}
	>
		{@render body()}
	</button>
{:else}
	<div class="notice {placement} tone-{tone}" {role} title={label}>
		{@render body()}
	</div>
{/if}

<style>
	.notice {
		--tone: var(--info, #4285f4);
		--on-tone: var(--alternate-text, #fff);
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-family);
		box-sizing: border-box;
	}
	.tone-primary {
		--tone: var(--primary, #0058bd);
	}
	.tone-info {
		--tone: var(--info, #4285f4);
	}
	.tone-success {
		--tone: var(--success, #0f9d58);
	}
	.tone-warning {
		--tone: var(--warning, #f4b400);
		/* yellow needs dark text to stay readable */
		--on-tone: var(--text, #1b1c1c);
	}
	.tone-error {
		--tone: var(--error, #d93025);
	}

	button.notice {
		border: none;
		cursor: pointer;
		user-select: none;
		text-align: left;
	}

	/* Floating: 2013 pill just below the top bar, centered over the page.
	 * Above the Topbar (50) and Menubar (40) bars, below popovers (60), so a
	 * toast like "Settings updated" is never hidden behind the shell.
	 *
	 * It drops in from under the top bar (a notice announces itself, it does
	 * not slide in from the edge of the screen) and leaves instantly: the
	 * caller removes it, and no exit transition is declared. The
	 * `translateX(-50%)` centering is part of both keyframes. */
	.floating {
		position: fixed;
		top: 64px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 55;
		max-width: calc(100vw - 32px);
		padding: 10px 20px;
		border-radius: 9999px;
		background: var(--tone);
		color: var(--on-tone);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: 1;
		animation: notice-drop var(--motion-menu) var(--ease-out);
		transition:
			box-shadow var(--motion-fast) var(--ease-out),
			opacity var(--motion-fast) var(--ease-out);
	}
	@keyframes notice-drop {
		from {
			opacity: 0;
			transform: translate(-50%, -8px);
		}
	}
	button.floating:hover {
		box-shadow: 0 3px 12px rgba(0, 0, 0, 0.3);
		opacity: 0.95;
	}

	/* Inline: tile with a tone left border on a light tint. */
	.inline {
		width: 100%;
		padding: 10px 14px;
		border: 1px solid var(--border-color, #e5e5e5);
		border-left: 3px solid var(--tone);
		border-radius: 2px;
		background: color-mix(in srgb, var(--tone) 8%, transparent);
		color: var(--secondary-text, #666);
		font-size: var(--type-body-size);
		line-height: 1.4;
	}

	.notice-icon {
		display: inline-flex;
		flex-shrink: 0;
	}
	.notice-icon :global(svg) {
		fill: currentColor;
	}
	.notice-text {
		flex: 1 1 auto;
		min-width: 0;
	}
	.notice-action {
		flex-shrink: 0;
		margin-left: 8px;
	}
</style>
