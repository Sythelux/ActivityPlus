<script lang="ts">
	import { settings, MAX_COLUMNS_AUTO, MAX_COLUMNS_MAX } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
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

	function changeLayout(next: Layout): void {
		const previous = $settings.multiLineMode;
		settings.setMultiLineMode(next === 'multi');
		page.notify(() => settings.setMultiLineMode(previous));
	}

	function changeColumns(event: Event): void {
		const previous = maxColumns;
		settings.setMaximumNumberOfColumns(Number((event.currentTarget as HTMLSelectElement).value));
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
			<select
				class="select"
				value={String(maxColumns)}
				disabled={layout === 'single'}
				onchange={changeColumns}
				aria-labelledby={labelId}
				aria-describedby={describedBy || undefined}
			>
				<option value={String(MAX_COLUMNS_AUTO)}>{$t(I18nTags.settings.columns_auto_recommended)}</option>
				{#each columnChoices as count (count)}
					<option value={String(count)}>{count}</option>
				{/each}
			</select>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<style>
	.select {
		min-width: 200px;
		padding: 8px 10px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: 0.875rem;
	}
	.select:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
</style>
