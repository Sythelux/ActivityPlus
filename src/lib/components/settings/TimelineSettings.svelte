<script lang="ts">
	import { settings, MAX_COLUMNS_AUTO, MAX_COLUMNS_MAX } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import SelectMenu from '$lib/components/SelectMenu.svelte';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import RadioGroup from './RadioGroup.svelte';

	/**
	 * Timeline: a Single / Multi-column radio (was a switch) and a column
	 * select with "Auto (recommended)" (was a stepper). Auto is stored as
	 * `MAX_COLUMNS_AUTO` (0), as before.
	 */
	const page = getSettingsPage();

	type Layout = 'single' | 'multi';
	const layout = $derived<Layout>($settings.multiLineMode ? 'multi' : 'single');
	const maxColumns = $derived($settings.maximumNumberOfColumnsInMultiLineMode);

	const layoutOptions = $derived([
		{
			value: 'single' as Layout,
			label: $t(I18nTags.settings.layout_single),
			hint: $t(I18nTags.settings.layout_single_hint)
		},
		{
			value: 'multi' as Layout,
			label: $t(I18nTags.settings.layout_multi),
			hint: $t(I18nTags.settings.layout_multi_hint)
		}
	]);

	const columnChoices = Array.from({ length: MAX_COLUMNS_MAX }, (_, i) => i + 1);

	/** "Auto (recommended)" then 1…MAX, stored as numbers (Auto is 0). */
	const columnOptions = $derived([
		{ value: MAX_COLUMNS_AUTO, label: $t(I18nTags.settings.columns_auto_recommended) },
		...columnChoices.map((count) => ({ value: count, label: String(count) }))
	]);

	function changeLayout(next: Layout): void {
		const previous = $settings.multiLineMode;
		settings.setMultiLineMode(next === 'multi');
		page.notify(() => settings.setMultiLineMode(previous));
	}

	function changeColumns(next: number): void {
		const previous = maxColumns;
		settings.setMaximumNumberOfColumns(next);
		page.notify(() => settings.setMaximumNumberOfColumns(previous));
	}
</script>

<SettingsGroup groupId="timeline.layout">
	<SettingRow id="timeline.layout" label={$t(I18nTags.settings.layout_label)} stacked>
		{#snippet control({ labelId })}
			<RadioGroup
				name="timeline-layout"
				value={layout}
				options={layoutOptions}
				labelledby={labelId}
				onchange={changeLayout}
			/>
		{/snippet}
	</SettingRow>

	<SettingRow
		id="timeline.maximum_columns"
		label={$t(I18nTags.settings.maximum_columns)}
		hint={$t(I18nTags.settings.maximum_columns_hint)}
		disabled={layout === 'single'}
		reason={$t(I18nTags.settings.columns_disabled_reason)}
	>
		{#snippet control({ labelId, describedBy })}
			<SelectMenu
				value={maxColumns}
				options={columnOptions}
				onchange={changeColumns}
				disabled={layout === 'single'}
				labelledby={labelId}
				describedby={describedBy}
			/>
		{/snippet}
	</SettingRow>
</SettingsGroup>
