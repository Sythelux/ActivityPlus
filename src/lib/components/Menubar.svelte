<script lang="ts">
	/**
	 * Menubar: 48px filter tabs below Topbar.
	 * Tokens from Ref/mocks/stream: bg #f5f3f3, height 48px, border-bottom 1px #e3e2e2.
	 * Active tab: border-b-3 #0058bd, font-bold, text-primary.
	 * Swappable per route: Home shows Following/Local/Public/<lists>/More,
	 * Explore shows Discover/Hot/Tags/People/Links, Groups shows the
	 * subscribed groups plus More.
	 */
	type TabItem = {
		label: string;
		href: string;
		icon?: string;
		disabled?: boolean;
		title?: string;
	};

	let {
		tabs,
		activeHref
	}: {
		/** Tab items to render. */
		tabs: TabItem[];
		/** The href of the currently active tab. */
		activeHref: string;
	} = $props();
</script>

<nav class="menubar" aria-label="Filters">
	<div class="menubar-inner">
		{#each tabs as tab (tab.href)}
			{#if tab.disabled}
				<span class="tab disabled" aria-disabled="true" title={tab.title}>
					{tab.label}
				</span>
			{:else}
				<a
					class="tab"
					class:active={activeHref === tab.href}
					href={tab.href}
					title={tab.title}
				>
					{#if tab.icon}<span class="material-symbols-outlined tab-icon" aria-hidden="true">{tab.icon}</span>{/if}
					{tab.label}
				</a>
			{/if}
		{/each}
	</div>
</nav>

<style>
	/* Menubar: 48px contextual filter bar. Unlike the viewport-anchored Topbar,
	   its tabs align with the centred content they filter (issue #105
	   decision 8): same cap and same 20px gutter as the lake. */
	.menubar {
		position: fixed;
		top: 64px;
		left: 0;
		right: 0;
		height: 48px;
		z-index: 40;
		background: var(--menubar-bg);
		border-bottom: 1px solid var(--border-color);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
	}

	.menubar-inner {
		display: flex;
		align-items: center;
		gap: 24px;
		height: 100%;
		padding: 0 20px;
		max-width: var(--content-max-width);
		margin: 0 auto;
		overflow-x: auto;
		/* Hide scrollbar on Chrome/Safari/Edge */
		-ms-overflow-style: none;
		scrollbar-width: none;
	}
	.menubar-inner::-webkit-scrollbar {
		display: none;
	}

	.tab {
		display: flex;
		align-items: center;
		height: 100%;
		padding: 0 8px;
		font-size: 13px;
		font-weight: 600;
		line-height: 18px;
		color: var(--secondary-text);
		text-decoration: none;
		white-space: nowrap;
		transition: color var(--motion-fast) var(--ease-out);
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
	}
	.tab:hover {
		color: var(--primary);
		text-decoration: none;
	}
	.tab.active {
		color: var(--primary);
		border-bottom-color: var(--primary);
	}
	.tab-icon {
		font-size: 16px;
		margin-right: 4px;
	}
	.tab.disabled {
		opacity: 0.4;
		cursor: not-allowed;
		pointer-events: none;
	}
</style>
