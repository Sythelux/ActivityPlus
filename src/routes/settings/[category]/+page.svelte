<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { isSettingsCategory, settingsCategory } from '$lib/search/settingsSearch';
	import { SETTINGS_PANES } from '$lib/components/settings/panes';

	/**
	 * `/settings/[category]` (issue #107): the detail pane for one category.
	 * Real routes keep the back button and deep links working; an unknown
	 * category goes back to the list. The page title belongs to the layout.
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
		<a class="back" href="/settings">
			<span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
			{$t(I18nTags.settings.back)}
		</a>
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
		margin: 0;
		font-size: 18px;
		font-weight: 700;
		color: var(--text);
	}
	.pane-sub {
		margin: 4px 0 8px;
		font-size: 13px;
		line-height: 1.25rem;
		color: var(--secondary-text);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin-bottom: 8px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		text-decoration: none;
	}
	.back .material-symbols-outlined {
		font-size: 18px;
	}
	.back:hover {
		text-decoration: underline;
	}
	@media (min-width: 900px) {
		/* Desktop has the page heading and the active nav row; the pane is the
		   tiles alone, as the approved mock shows. The back link and the
		   description go, but the category heading stays in the tree: the tiles
		   are `h3`, so hiding it outright would jump `h1` to `h3`. */
		.pane-header {
			padding-top: 0;
		}
		.back,
		.pane-sub {
			display: none;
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
	}
</style>
