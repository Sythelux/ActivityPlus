<script lang="ts">
	import { createFeaturedTag, deleteFeaturedTag } from '$lib/api';
	import { settings } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';

	/**
	 * Lists, tags and filters: the Lists link, featured hashtags, and a link
	 * to the muted accounts and posts management view.
	 */
	const page = getSettingsPage();

	let newTag = $state('');

	async function addFeaturedTag(name: string, undoable = true): Promise<void> {
		const clean = name.trim().replace(/^#+/, '');
		if (!clean) return;
		page.clearError('lists.featured');
		try {
			const tag = await createFeaturedTag(clean);
			page.featuredTags = [...page.featuredTags, tag];
			if (undoable) {
				newTag = '';
				page.notify(() => void removeFeaturedTag(tag.id, tag.name, false));
			} else {
				page.notify(undefined, $t(I18nTags.settings.undone));
			}
		} catch (err: unknown) {
			page.fail('lists.featured', err);
		}
	}

	async function removeFeaturedTag(id: string, name: string, undoable = true): Promise<void> {
		page.clearError('lists.featured');
		try {
			await deleteFeaturedTag(id);
			page.featuredTags = page.featuredTags.filter((tag) => tag.id !== id);
			if (undoable) page.notify(() => void addFeaturedTag(name, false));
			else page.notify(undefined, $t(I18nTags.settings.undone));
		} catch (err: unknown) {
			page.fail('lists.featured', err);
		}
	}

	const mutedSummary = $derived(
		[
			$t(I18nTags.settings.muted_summary_users, { count: $settings.mutedUserIds.length }),
			$t(I18nTags.settings.muted_summary_posts, { count: $settings.mutedStatusIds.length })
		].join(', ')
	);
</script>

<SettingsGroup groupId="lists.lists">
	<SettingRow
		id="lists.manage"
		label={$t(I18nTags.settings.manage_lists)}
		hint={$t(I18nTags.settings.lists_sub)}
	>
		{#snippet control()}
			<a class="secondary-action link-btn" href="/lists">{$t(I18nTags.settings.open)}</a>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<SettingsGroup groupId="lists.hashtags">
	<SettingRow
		id="lists.featured"
		label={$t(I18nTags.settings.featured_tags)}
		hint={$t(I18nTags.settings.featured_tags_hint)}
		stacked
	>
		{#if page.featuredTags.length > 0}
			<ul class="chip-list" aria-label={$t(I18nTags.settings.featured_tags)}>
				{#each page.featuredTags as tag (tag.id)}
					<li class="chip">
						<span class="chip-label">#{tag.name}</span>
						<button
							type="button"
							class="chip-remove"
							onclick={() => void removeFeaturedTag(tag.id, tag.name)}
							aria-label={`${$t(I18nTags.settings.featured_tag_remove)} #${tag.name}`}
						>
							<span class="material-symbols-outlined" aria-hidden="true">close</span>
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="footnote">{$t(I18nTags.settings.no_featured_tags)}</p>
		{/if}
		<form
			class="add-form"
			onsubmit={(e) => {
				e.preventDefault();
				void addFeaturedTag(newTag);
			}}
		>
			<input
				class="text-input"
				type="text"
				name="featured_tag"
				bind:value={newTag}
				placeholder={$t(I18nTags.settings.featured_tag_placeholder)}
				aria-label={$t(I18nTags.settings.featured_tag_placeholder)}
			/>
			<button class="secondary-action" type="submit" disabled={!newTag.trim()}>
				{$t(I18nTags.settings.featured_tag_add)}
			</button>
		</form>
	</SettingRow>
</SettingsGroup>

<SettingsGroup groupId="lists.muted">
	<SettingRow id="lists.muted" label={$t(I18nTags.settings.muted_manage)} hint={mutedSummary}>
		{#snippet control()}
			<a class="secondary-action link-btn" href="/settings/muted">{$t(I18nTags.settings.manage)}</a>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<style>
	.link-btn {
		display: inline-block;
		text-decoration: none;
	}
	.chip-list {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 3px 4px 3px 10px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: color-mix(in srgb, var(--text) 4%, transparent);
		font-size: var(--type-body-size);
	}
	.chip-label {
		color: var(--secondary);
		font-weight: 600;
	}
	.chip-remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--secondary-text);
		cursor: pointer;
	}
	.chip-remove .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.chip-remove:hover {
		background: color-mix(in srgb, var(--text) 10%, transparent);
	}
	.chip-remove:focus-visible {
		outline: 2px solid var(--secondary);
	}
	.add-form {
		display: flex;
		gap: 8px;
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
	.footnote {
		margin: 0 0 8px;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}
</style>
