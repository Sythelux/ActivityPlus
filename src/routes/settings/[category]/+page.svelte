<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { isSettingsCategory, settingsCategory } from '$lib/search/settingsSearch';
	import { SETTINGS_PANES } from '$lib/components/settings/panes';

	/**
	 * `/settings/[category]`: the detail pane for one category.
	 * Real routes keep the back button and deep links working; an unknown
	 * category goes back to the list. The page title belongs to the layout.
	 *
	 * One description, not two: the pane's own `.pane-sub`
	 * is the only one, because the layout's `PageHeader` is gone. The heading
	 * stays in the tree and out of sight: the Menubar names the category, and
	 * the tiles inside are `h3`, so dropping the `h2` outright would jump `h1`
	 * to `h3`.
	 */
	const raw = $derived(page.params.category ?? '');
	const category = $derived(isSettingsCategory(raw) ? raw : null);

	$effect(() => {
		if (!category) void goto('/settings', { replaceState: true });
	});
</script>

{#if category}
	{@const def = settingsCategory(category)}
	<header class="pane-header">
		<h2 class="pane-title">{$t(def.titleTag)}</h2>
		<p class="pane-sub">{$t(def.subTag)}</p>
	</header>

	{@const Pane = SETTINGS_PANES[category]}
	<Pane />
{/if}

<style>
	.pane-header {
		padding-top: 8px;
	}
	.pane-title {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	.pane-sub {
		margin: 0 0 8px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
</style>
