<script lang="ts">
	import type { Entity } from 'megalodon';
	import SelectMenu from '$lib/components/SelectMenu.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import Switch from './Switch.svelte';

	/**
	 * Posting and privacy: the server-side account settings (merges the old
	 * "Who can interact", "Profile" and "Photos and videos" sections).
	 */
	const page = getSettingsPage();

	const account = $derived(page.account);
	const privacy = $derived((account?.source?.privacy as Entity.StatusVisibility) ?? 'public');
	const sensitiveDefault = $derived(Boolean(account?.source?.sensitive));
	const locked = $derived(Boolean(account?.locked));
	const discoverable = $derived(Boolean(account?.discoverable));
	// `indexable` defaults to true and `hide_collections` to false.
	const indexable = $derived(account?.indexable !== false);
	const showCollections = $derived(account?.hide_collections !== true);

	/** The four Mastodon status visibilities, each with the 2013 icon. */
	const visibilityOptions = $derived<
		{ value: Entity.StatusVisibility; label: string; icon: string }[]
	>([
		{
			value: 'public',
			icon: 'public',
			label: $t(I18nTags.common.status_visibility_public)
		},
		{
			value: 'unlisted',
			icon: 'lock_open',
			label: $t(I18nTags.common.status_visibility_unlisted)
		},
		{
			value: 'private',
			icon: 'group',
			label: $t(I18nTags.common.status_visibility_private)
		},
		{
			value: 'direct',
			icon: 'alternate_email',
			label: $t(I18nTags.common.status_visibility_direct)
		}
	]);
</script>

<SettingsGroup groupId="posting.posting">
	<SettingRow
		id="posting.default_visibility"
		label={$t(I18nTags.settings.default_visibility)}
		hint={$t(I18nTags.settings.default_visibility_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<SelectMenu
				value={privacy}
				options={visibilityOptions}
				onchange={(next) => void page.saveAccount('posting.default_visibility', { privacy: next })}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
			/>
		{/snippet}
	</SettingRow>

	<SettingRow
		id="posting.sensitive_default"
		label={$t(I18nTags.settings.sensitive_default)}
		hint={$t(I18nTags.settings.sensitive_default_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={sensitiveDefault}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) => void page.saveAccount('posting.sensitive_default', { sensitive: next })}
			/>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<SettingsGroup groupId="posting.followers">
	<SettingRow
		id="posting.manually_approve"
		label={$t(I18nTags.settings.manually_approve)}
		hint={$t(I18nTags.settings.manually_approve_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={locked}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) => void page.saveAccount('posting.manually_approve', { locked: next })}
			/>
		{/snippet}
	</SettingRow>

	<SettingRow
		id="posting.show_collections"
		label={$t(I18nTags.settings.show_collections)}
		hint={$t(I18nTags.settings.show_collections_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={showCollections}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) =>
					void page.saveAccount('posting.show_collections', { hideCollections: !next })}
			/>
		{/snippet}
	</SettingRow>

	<SettingRow
		id="posting.discoverable"
		label={$t(I18nTags.settings.discoverable)}
		hint={$t(I18nTags.settings.discoverable_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={discoverable}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) => void page.saveAccount('posting.discoverable', { discoverable: next })}
			/>
		{/snippet}
	</SettingRow>

	<SettingRow
		id="posting.indexable"
		label={$t(I18nTags.settings.indexable)}
		hint={$t(I18nTags.settings.indexable_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={indexable}
				disabled={!account}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) => void page.saveAccount('posting.indexable', { indexable: next })}
			/>
		{/snippet}
	</SettingRow>
</SettingsGroup>
