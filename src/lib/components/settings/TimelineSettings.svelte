<script lang="ts">
	import {
		settings,
		MAX_COLUMNS_AUTO,
		MAX_COLUMNS_MAX,
		CATCH_UP_MIDDLE_MIN,
		CATCH_UP_MIDDLE_MAX
	} from '$lib/stores/settings';
	import { acrossDismissed, dismissAcross, restoreAcross } from '$lib/stores/catchUpTiles';
	import { wrappedDismissed, restoreWrapped, dismissWrapped, followSeason } from '$lib/stores/wrappedTile';
	import { getSeasonYear } from '$lib/wrapped/season';
	import { onMount } from 'svelte';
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

	const catchUpHours = $derived($settings.catchUpMiddleHours);
	const catchUpOptions = $derived(
		Array.from({ length: CATCH_UP_MIDDLE_MAX - CATCH_UP_MIDDLE_MIN + 1 }, (_, i) => {
			const hours = CATCH_UP_MIDDLE_MIN + i;
			return { value: hours, label: $t(I18nTags.settings.catch_up_hours_option, { n: hours }) };
		})
	);

	function changeCatchUp(next: number): void {
		const previous = catchUpHours;
		settings.setCatchUpMiddleHours(next);
		page.notify(() => settings.setCatchUpMiddleHours(previous));
	}

	// Dismissing "Across all your lists" is permanent, so Settings is its undo.
	function showAcrossAgain(): void {
		restoreAcross();
		page.notify(() => dismissAcross());
	}

	function showWrappedAgain(): void {
		restoreWrapped();
		page.notify(() => dismissWrapped());
	}

	// The restore flag is per season: point the store at the one the server is running, if any.
	onMount(() => {
		void getSeasonYear().then(followSeason);
	});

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

<SettingsGroup groupId="timeline.catch_up">
	<SettingRow
		id="timeline.catch_up_middle"
		label={$t(I18nTags.settings.catch_up_middle)}
		hint={$t(I18nTags.settings.catch_up_middle_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<SelectMenu
				value={catchUpHours}
				options={catchUpOptions}
				onchange={changeCatchUp}
				labelledby={labelId}
				describedby={describedBy}
			/>
		{/snippet}
	</SettingRow>
	<SettingRow
		id="timeline.catch_up_across"
		label={$t(I18nTags.settings.catch_up_across)}
		hint={$t(I18nTags.settings.catch_up_across_hint)}
		disabled={!$acrossDismissed}
		reason={$t(I18nTags.settings.catch_up_across_shown)}
	>
		{#snippet control({ describedBy })}
			<button
				type="button"
				class="secondary-action"
				disabled={!$acrossDismissed}
				aria-describedby={describedBy}
				onclick={showAcrossAgain}
			>
				{$t(I18nTags.settings.catch_up_across_restore)}
			</button>
		{/snippet}
	</SettingRow>
	<SettingRow
		id="timeline.wrapped_tile"
		label={$t(I18nTags.settings.wrapped_tile)}
		hint={$t(I18nTags.settings.wrapped_tile_hint)}
		disabled={!$wrappedDismissed}
		reason={$t(I18nTags.settings.wrapped_tile_shown)}
	>
		{#snippet control({ describedBy })}
			<button
				type="button"
				class="secondary-action"
				disabled={!$wrappedDismissed}
				aria-describedby={describedBy}
				onclick={showWrappedAgain}
			>
				{$t(I18nTags.settings.wrapped_tile_restore)}
			</button>
		{/snippet}
	</SettingRow>
</SettingsGroup>
