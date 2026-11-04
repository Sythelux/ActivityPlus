<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { rowIdsOfGroup, settingsGroup, settingsRow } from '$lib/search/settingsSearch';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';

	/**
	 * One settings group as its own tile in the right-hand column. The tile carries the group title, its one-line description and
	 * its storage-scope chip, the way the stacked cards on Explore > Tags each
	 * carry their own header.
	 *
	 * `rowId` renders a tile for a single row instead of a whole group: the row
	 * is then the tile's title and help, and the pane supplies the control as
	 * the body. Advanced > Services uses `collapsible` for its provider lists.
	 */
	let {
		groupId,
		rowId,
		sub,
		collapsible = false,
		summary,
		children
	}: {
		groupId: string;
		/** Render this row as the tile's own header instead of the group's. */
		rowId?: string;
		/** Short help line under the title; overrides the row's help text. */
		sub?: string;
		/** Render as a `details` disclosure, collapsed until opened. */
		collapsible?: boolean;
		/** One-line state summary shown next to a collapsible title. */
		summary?: string;
		children: Snippet;
	} = $props();

	const page = getSettingsPage();
	const def = $derived(settingsGroup(groupId));
	const row = $derived(rowId ? settingsRow(rowId) : undefined);
	const rows = $derived(rowId ? [rowId] : rowIdsOfGroup(groupId));
	const visible = $derived(page.searching ? page.anyRowVisible(rows) : true);
	const titleTag = $derived(row ? row.labelTag : (def?.titleTag ?? ''));
	const subText = $derived(sub ?? (row?.helpTag ? $t(row.helpTag) : undefined));
	const headingId = $derived(`settings-group-${groupId.replace(/\W/g, '-')}`);

	let manualOpen = $state(false);
	// While searching, a group with matches opens itself.
	const open = $derived(page.searching ? visible : manualOpen);

	function onToggle(event: Event): void {
		if (page.searching) return;
		manualOpen = (event.currentTarget as HTMLDetailsElement).open;
	}
</script>

{#snippet scopeLabel()}
	{#if def?.scope}
		<span class="scope">
			<span class="material-symbols-outlined" aria-hidden="true"
				>{def.scope === 'server' ? 'cloud_done' : 'computer'}</span
			>
			{def.scope === 'server' ? $t(I18nTags.settings.scope_server) : $t(I18nTags.settings.scope_browser)}
		</span>
	{/if}
{/snippet}

{#if def && visible}
	{#if collapsible}
		<details class="tile collapsible" {open} ontoggle={onToggle} data-setting-group={groupId}>
			<summary class="tile-summary">
				<span class="material-symbols-outlined chevron" aria-hidden="true">chevron_right</span>
				<span class="summary-text">
					<h3 class="tile-title" id={headingId}>{$t(titleTag)}</h3>
					{#if summary}<span class="summary-line">{summary}</span>{/if}
				</span>
				{@render scopeLabel()}
			</summary>
			<div class="tile-body collapsible-body">
				{#if subText}<p class="tile-sub">{subText}</p>{/if}
				{@render children()}
			</div>
		</details>
	{:else}
		<section
			class="tile"
			aria-labelledby={headingId}
			data-setting-group={groupId}
			data-setting-row={rowId}
		>
			<header class="tile-header">
				<h3 class="tile-title" id={headingId}>{$t(titleTag)}</h3>
				{@render scopeLabel()}
			</header>
			{#if subText}<p class="tile-sub">{subText}</p>{/if}
			<div class="tile-body">
				{@render children()}
			</div>
		</section>
	{/if}
{/if}

<style>
	/* One card per group, the way the tag page stacks its cards. */
	.tile {
		background: var(--card-bg);
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
		padding: 14px 16px 12px;
		margin-bottom: 12px;
	}
	.tile:last-child {
		margin-bottom: 0;
	}
	.tile-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px 12px;
	}
	.tile-title {
		margin: 0;
		flex: 1 1 auto;
		min-width: 0;
		font-size: var(--type-section-size);
		line-height: var(--type-section-leading);
		font-weight: 700;
		color: var(--text);
	}
	.tile-sub {
		margin: 2px 0 0;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
	/* Storage scope: a status pill on the header, not a control. */
	.scope {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
		padding: 1px 8px 1px 6px;
		border: 1px solid var(--border-color);
		border-radius: 9999px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
		white-space: nowrap;
	}
	.scope .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.tile-body {
		margin-top: 6px;
	}

	.tile-summary {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		cursor: pointer;
		list-style: none;
	}
	.tile-summary::-webkit-details-marker {
		display: none;
	}
	.tile-summary:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}
	.chevron {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
		flex-shrink: 0;
		transition: transform var(--motion-fast) var(--ease-out);
	}
	.collapsible[open] .chevron {
		transform: rotate(90deg);
	}
	.summary-text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.summary-line {
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
	}
	.collapsible-body {
		padding-left: 28px;
	}
	@media (max-width: 600px) {
		.collapsible-body {
			padding-left: 0;
		}
	}
</style>
