<script lang="ts">
	import { onMount } from 'svelte';

	/**
	 * Popover, reusable 320px popup anchored to a trigger button.
	 * Tokens from Ref/mocks/stream: bg #fff, 1px #c2c6d5, 2px, 0 8px 24px shadow.
	 * role=dialog, clickOutside to close, Escape to close.
	 */
	let {
		onclose,
		children
	}: {
		/** Called when the popover should close (click outside, Escape). */
		onclose: () => void;
		/** Popover content (slot). */
		children: any;
	} = $props();

	let popoverEl = $state<HTMLDivElement | null>(null);

	onMount(() => {
		function handleClickOutside(event: MouseEvent) {
			// Use composedPath() rather than popoverEl.contains(event.target):
			// a click handler inside the popover may swap its own clicked element
			// out of the DOM synchronously (e.g. a button replaced by confirm UI),
			// which disconnects event.target before this bubbles to document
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

<div class="popover" bind:this={popoverEl} role="dialog">
	{@render children()}
</div>

<style>
	/* 320px #fff 1px #c2c6d5 2px 0 8px 24px, Ref/mocks/stream base rect */
	.popover {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		width: 320px;
		background: #fff;
		border: 1px solid #c2c6d5;
		border-radius: 2px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		z-index: 60;
		padding: 12px;
		overflow: hidden;
	}
</style>
