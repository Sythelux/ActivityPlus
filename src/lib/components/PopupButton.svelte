<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * PopupButton: shared shell for topbar icon-buttons that open a popup
	 * (waffle, notifications, etc.). Handles the 40px circle button, active
	 * state, optional badge, and popup show/hide.
	 *
	 * `open` is bindable so parents can react (e.g. fetch on open).
	 */
	let {
		icon,
		label,
		badge = 0,
		onclose,
		open = $bindable(false),
		children
	}: {
		icon: string;
		label: string;
		badge?: number;
		onclose?: () => void;
		open?: boolean;
		children: Snippet;
	} = $props();

	function toggle() {
		open = !open;
	}

	function close() {
		open = false;
		onclose?.();
	}
</script>

<div class="popup-btn-wrap" role="group" aria-label={label}>
	<button
		class="popup-btn"
		class:active={open}
		type="button"
		aria-label={label}
		aria-haspopup="true"
		aria-expanded={open}
		onclick={toggle}
	>
		<span class="material-symbols-outlined">{icon}</span>
		{#if badge > 0}
			<span class="popup-badge">{badge > 99 ? '99+' : badge}</span>
		{/if}
	</button>

	{#if open}
		{@render children()}
	{/if}
</div>

<style>
	.popup-btn-wrap {
		position: relative;
	}

	.popup-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		width: 40px;
		height: 40px;
		padding: 0;
		border: none;
		background: transparent;
		border-radius: 50%;
		cursor: pointer;
		color: var(--secondary-text);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.popup-btn:hover {
		background: var(--surface-hover);
	}
	.popup-btn.active {
		color: var(--secondary);
		background: color-mix(in srgb, var(--secondary) 8%, transparent);
	}
	.popup-btn .material-symbols-outlined {
		font-size: var(--icon-standard);
	}

	.popup-badge {
		position: absolute;
		top: 4px;
		right: 4px;
		min-width: 14px;
		height: 14px;
		padding: 0 3px;
		background: var(--error);
		color: var(--alternate-text);
		font-size: var(--type-small-size);
		font-weight: 400;
		line-height: var(--type-small-leading);
		text-align: center;
		border-radius: 2px;
	}
</style>
