<script lang="ts">
	import { onMount } from 'svelte';
	import { anchored } from '$lib/anchored';

	/**
	 * Popover: reusable 320px popup anchored to a trigger button.
	 * Tokens from Ref/mocks/stream: bg #fff, 1px #c2c6d5, 2px, 0 8px 24px shadow.
	 * role=dialog, clickOutside to close, Escape to close.
	 *
	 * Pass `anchor` when the caller cannot rely on the popover staying inside a
	 * stacking context of its own (a status card is one, thanks to the flip
	 * transform): the popover is then portalled to `document.body` and pinned
	 * to the trigger, so it can never be covered by a neighbouring tile.
	 *
	 * Entrance is declared, not scripted (#131): a `@starting-style` block plus
	 * a transition settles the popover out of its trigger over the 130ms menu
	 * step, and it leaves the instant it is dismissed. Browsers without
	 * `@starting-style` get today's instant appearance.
	 */
	let {
		onclose,
		anchor = null,
		gap = 8,
		placement = 'bottom-right',
		children
	}: {
		/** Called when the popover should close (click outside, Escape). */
		onclose: () => void;
		/** Trigger element getter; enables the body portal. */
		anchor?: (() => HTMLElement | null) | null;
		/** Gap between trigger and popover when portalled. */
		gap?: number;
		/** Which trigger edge the popover lines up with. */
		placement?: 'bottom-left' | 'bottom-right';
		/** Popover content (slot). */
		children: any;
	} = $props();

	let popoverEl = $state<HTMLDivElement | null>(null);

	// Always an action: with no `anchor` the getter resolves to null, so the
	// action leaves the popover in its original absolute-anchored place.
	function noAnchor(): null {
		return null;
	}
	const anchorOptions = $derived({
		anchor: anchor ?? noAnchor,
		gap,
		placement
	});

	onMount(() => {
		function handleClickOutside(event: MouseEvent) {
			// Use composedPath() rather than popoverEl.contains(event.target):
			// a click handler inside the popover may swap its own clicked element
			// out of the DOM synchronously (e.g. a button replaced by confirm UI),
			// which disconnects event.target before this bubbles to document,
			// contains() then wrongly reports "outside". composedPath() is fixed
			// at dispatch time and stays correct regardless of later DOM mutation.
			if (popoverEl && !event.composedPath().includes(popoverEl)) {
				onclose();
			}
		}
		function handleKeydown(event: KeyboardEvent) {
			if (event.key === 'Escape') onclose();
		}

		// Delay to avoid closing on the same click that opened
		requestAnimationFrame(() => {
			document.addEventListener('click', handleClickOutside);
			document.addEventListener('keydown', handleKeydown);
		});

		return () => {
			document.removeEventListener('click', handleClickOutside);
			document.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<div
	class="popover"
	class:align-left={placement === 'bottom-left'}
	bind:this={popoverEl}
	role="dialog"
	use:anchored={anchorOptions}
>
	{@render children()}
</div>

<style>
	/* Global/base popover rect (waffle, notifications, account): broad
	   floating shadow because it floats above the whole page. Small in-card
	   context menus keep the tight 0 2px 10px recipe instead (#105). */
	.popover {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: 320px;
		background: var(--card-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		z-index: 60;
		padding: 12px;
		overflow: hidden;
		color: var(--text);
		/* Origin, not bottom: the popover settles out of the control that
		   opened it, a few pixels up its own axis. */
		transform-origin: top right;
		transition:
			opacity var(--motion-menu) var(--ease-out),
			transform var(--motion-menu) var(--ease-out);
	}
	.popover.align-left {
		transform-origin: top left;
	}
	@starting-style {
		.popover {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
</style>
