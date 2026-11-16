<script lang="ts">
	import { onMount } from 'svelte';
	import { anchored, anchorTrigger, type AnchoredActionOptions } from '$lib/anchored';

	/**
	 * Popover: reusable 320px popup anchored to a trigger button.
	 * Tokens: bg #fff, 1px #c2c6d5, 2px, 0 8px 24px shadow.
	 * role=dialog, clickOutside to close, Escape to close.
	 *
	 * Every popover is portalled to `document.body` and pinned to its trigger by
	 * `$lib/anchored`, so no ancestor (an `overflow: hidden` band, a flip
	 * transform, the masonry tiles) can clip or cover it, and it flips above
	 * the trigger or slides inside the viewport when there is no room. The
	 * trigger is `anchor()` when given, else the element the popover was
	 * rendered into (the trigger's wrapper, e.g. `PopupButton`). Escape closes
	 * and returns focus to the trigger, and `aria-controls` on the trigger
	 * points at the popover while it is open.
	 *
	 * Entrance is declared, not scripted: a `@starting-style` block plus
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
		/** Trigger element getter; defaults to the element the popover was rendered into. */
		anchor?: (() => HTMLElement | null) | null;
		/** Gap between trigger and popover when portalled. */
		gap?: number;
		/** Which trigger edge the popover lines up with. */
		placement?: 'bottom-left' | 'bottom-right';
		/** Popover content (slot). */
		children: any;
	} = $props();

	let popoverEl = $state<HTMLDivElement | null>(null);

	const uid = $props.id();
	// The element the popover is rendered into, read before it is portalled.
	let host: HTMLElement | null = null;
	function portal(node: HTMLElement, options: AnchoredActionOptions) {
		host = node.parentElement;
		return anchored(node, options);
	}
	function trigger(): HTMLElement | null {
		return anchor?.() ?? host;
	}
	const anchorOptions = $derived({
		anchor: trigger,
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
			if (event.key !== 'Escape') return;
			const el = trigger();
			onclose();
			if (el) anchorTrigger(el).focus();
		}

		// Delay to avoid closing on the same click that opened
		requestAnimationFrame(() => {
			document.addEventListener('click', handleClickOutside);
			document.addEventListener('keydown', handleKeydown);
		});

		const controls = !anchor && host ? anchorTrigger(host) : null;
		controls?.setAttribute('aria-controls', uid);

		return () => {
			controls?.removeAttribute('aria-controls');
			document.removeEventListener('click', handleClickOutside);
			document.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

<div
	class="popover"
	id={uid}
	class:align-left={placement === 'bottom-left'}
	bind:this={popoverEl}
	role="dialog"
	use:portal={anchorOptions}
>
	{@render children()}
</div>

<style>
	/* Global/base popover rect (waffle, notifications, account): broad
	   floating shadow because it floats above the whole page. Small in-card
	   context menus keep the tight 0 2px 10px recipe instead. */
	.popover {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: 320px;
		max-width: calc(100vw - 16px);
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
