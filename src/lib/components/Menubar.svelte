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
	/* Menubar: 48px #f5f3f3, Ref/mocks/stream/index.html subnav */
	.menubar {
		position: fixed;
		top: 64px;
		left: 0;
		right: 0;
		height: 48px;
		z-index: 40;
		background: #f5f3f3;
		border-bottom: 1px solid #e3e2e2;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
	}

	.menubar-inner {
		display: flex;
		align-items: center;
		gap: 24px;
		height: 100%;
		padding: 0 32px;
		max-width: 1200px;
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
		color: #454747;
		text-decoration: none;
		white-space: nowrap;
		transition: color 0.16s;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
	}
	.tab:hover {
		color: #0058bd;
		text-decoration: none;
	}
	.tab.active {
		color: #0058bd;
		border-bottom-color: #0058bd;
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
