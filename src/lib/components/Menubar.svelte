<script lang="ts">
	import { page } from '$app/state';
	import { areaFor } from '$lib/navigation';
	import { areaInkStyle } from '$lib/areas';
	import {
		menubarActions,
		menubarItemKey,
		menubarLinks,
		type MenubarItem
	} from '$lib/menubar';

	/**
	 * Menubar: 48px filter tabs below Topbar.
	 * Tokens from Ref/mocks/stream: bg #f5f3f3, height 48px, border-bottom 1px #e3e2e2.
	 * Active tab: border-b-3 in the current area's ink (issue #125; `--primary`
	 * on a route outside every area), font-bold, text in that same ink.
	 * Swappable per route: Home shows Following/Local/Public/<lists>/More,
	 * Explore shows Discover/Hot/Tags/People/Links, Groups shows the
	 * subscribed groups plus More.
	 *
	 * A set may end with one **action** (`$lib/menubar`): a control that opens
	 * a surface instead of navigating (the Settings strip's magnifier). It is
	 * not a tab, so it never takes part in active matching and it renders as a
	 * button: an icon-only face with its label as the accessible name, or the
	 * label itself when it has no icon.
	 */
	let {
		tabs,
		activeHref
	}: {
		/** Items to render, in order. */
		tabs: MenubarItem[];
		/** The href of the currently active tab. */
		activeHref: string;
	} = $props();

	// The area the shell is in (issue #125). The layout chooses the tab set; this
	// resolves the same URL the Topbar does, through the one route→area map, so
	// the active tab here and the active destination above cannot disagree about
	// the hue. Derived from the path rather than passed in: a prop would be a
	// second answer to "where am I" that a caller could get wrong.
	const area = $derived(areaFor(page.url.pathname));
</script>

<nav class="menubar" aria-label="Filters" style={areaInkStyle(area)}>
	<div class="menubar-inner">
		<div class="strip">
			{#each menubarLinks(tabs) as tab (menubarItemKey(tab))}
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
		{#each menubarActions(tabs) as action (menubarItemKey(action))}
			<!-- The trailing action sits outside the scrolling strip: it opens the
			     surface that filters the page, so it must not be something you
			     reach by scrolling past every tab on a phone. -->
			<button
				type="button"
				class="tab action"
				class:pressed={action.pressed}
				aria-pressed={action.pressed}
				title={action.title ?? action.label}
				aria-label={action.label}
				onclick={action.onselect}
			>
				{#if action.icon}
					<span class="material-symbols-outlined tab-icon action-icon" aria-hidden="true"
						>{action.icon}</span
					>
					{#if action.labelled}<span class="action-label">{action.label}</span>{/if}
				{:else}
					{action.label}
				{/if}
			</button>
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
		height: 100%;
		padding: 0 20px;
		max-width: var(--content-max-width);
		margin: 0 auto;
	}

	/* The links are the scrolling part: the tab set is longer than a phone and
	   scrolls sideways, while the trailing action stays in view. */
	.strip {
		display: flex;
		align-items: center;
		gap: 24px;
		height: 100%;
		min-width: 0;
		flex: 1 1 auto;
		overflow-x: auto;
		/* Hide scrollbar on Chrome/Safari/Edge */
		-ms-overflow-style: none;
		scrollbar-width: none;
	}
	.strip::-webkit-scrollbar {
		display: none;
	}

	.tab {
		display: flex;
		align-items: center;
		height: 100%;
		padding: 0 8px;
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: var(--type-button-leading);
		color: var(--secondary-text);
		text-decoration: none;
		white-space: nowrap;
		transition: color var(--motion-fast) var(--ease-out);
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
	}
	.tab:hover {
		color: var(--area-current-ink, var(--primary));
		text-decoration: none;
	}
	/* The active tab is the current area's mark (issue #125), not the global
	   active role: on Explore › Hot it is the same What's Hot hue the Topbar's
	   Explore destination and the Waffle tile carry. */
	.tab.active {
		color: var(--area-current-ink, var(--primary));
		border-bottom-color: var(--area-current-ink, var(--primary));
	}
	.tab-icon {
		font-size: var(--icon-nav);
		margin-right: 4px;
	}
	.tab.disabled {
		opacity: 0.4;
		cursor: not-allowed;
		pointer-events: none;
	}
	/* A trailing action is a control, not a link: it takes the tab metrics so
	   it sits in the strip, but it carries no underline of its own and keeps
	   the button's own font stack. It is pinned to the end of the bar, outside
	   the scroll area, so a phone never has to scroll to reach it. */
	.tab.action {
		flex: 0 0 auto;
		margin-left: 16px;
		border: none;
		border-bottom: 3px solid transparent;
		background: none;
		font-family: var(--font-family);
		cursor: pointer;
	}
	.tab.action:focus-visible {
		outline: 2px solid var(--area-current-ink, var(--primary));
		outline-offset: -2px;
	}
	.tab.action.pressed {
		color: var(--area-current-ink, var(--primary));
		border-bottom-color: var(--area-current-ink, var(--primary));
	}
	.tab.action .action-icon {
		margin-right: 0;
		font-size: var(--icon-nav);
	}
	.tab.action .action-icon + .action-label {
		margin-left: 4px;
	}
</style>
