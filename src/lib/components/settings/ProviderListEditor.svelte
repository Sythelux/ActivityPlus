<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Add/remove editor for one provider list (Advanced > Services): the
	 * read-only entries the server admin configured, an Add field, and the
	 * user's own entries with Remove. Storage is the caller's job.
	 */
	let {
		items,
		adminItems = [],
		placeholder,
		emptyText,
		onadd,
		onremove
	}: {
		/** The user's own entries. */
		items: readonly string[];
		/** Deployment-level entries, shown read-only. */
		adminItems?: readonly string[];
		placeholder: string;
		emptyText: string;
		onadd: (value: string) => void;
		onremove: (value: string) => void;
	} = $props();

	let draft = $state('');

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		if (!draft.trim()) return;
		onadd(draft);
		draft = '';
	}
</script>

{#if adminItems.length > 0}
	<div class="admin-block">
		<p class="admin-lead">
			<span class="material-symbols-outlined" aria-hidden="true">lock</span>
			{$t(I18nTags.settings.admin_providers)}
		</p>
		<ul class="entry-list" aria-label={$t(I18nTags.settings.admin_providers)}>
			{#each adminItems as entry (entry)}
				<li class="entry"><span class="entry-id">{entry}</span></li>
			{/each}
		</ul>
		<p class="footnote">{$t(I18nTags.settings.admin_providers_hint)}</p>
	</div>
{/if}

<form class="add-form" onsubmit={submit}>
	<input
		class="text-input"
		type="text"
		name="provider"
		bind:value={draft}
		{placeholder}
		aria-label={placeholder}
	/>
	<button class="secondary-action" type="submit" disabled={!draft.trim()}>
		{$t(I18nTags.settings.group_provider_add)}
	</button>
</form>

{#if items.length === 0 && adminItems.length === 0}
	<p class="footnote">{emptyText}</p>
{:else if items.length > 0}
	<ul class="entry-list">
		{#each items as entry (entry)}
			<li class="entry">
				<span class="entry-id">{entry}</span>
				<button
					class="secondary-action compact"
					type="button"
					onclick={() => onremove(entry)}
					aria-label={`${$t(I18nTags.settings.group_provider_remove)} ${entry}`}
				>{$t(I18nTags.settings.group_provider_remove)}</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.admin-block {
		margin: 8px 0 12px;
		padding: 8px 10px;
		border: 1px dashed var(--border-color);
		border-radius: 2px;
		background: color-mix(in srgb, var(--text) 3%, transparent);
	}
	.admin-lead {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 0 4px;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--secondary-text);
	}
	.admin-lead .material-symbols-outlined {
		font-size: var(--icon-nav);
	}
	.admin-block .entry {
		border-top: none;
	}
	.admin-block .entry-id {
		color: var(--secondary-text);
	}
	.add-form {
		display: flex;
		gap: 8px;
		margin: 8px 0;
	}
	.text-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: inherit;
		font-size: var(--type-button-size);
		color: var(--text);
		background: var(--card-bg);
	}
	.text-input:focus {
		outline: none;
		border-color: var(--secondary);
	}
	.entry-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.entry {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.entry:first-child {
		border-top: none;
	}
	.entry-id {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--type-button-size);
		color: var(--text);
	}
	.compact {
		padding: 4px 14px;
		font-size: var(--type-body-size);
	}
	.footnote {
		margin: 4px 0 0;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}
</style>
