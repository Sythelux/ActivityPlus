<script lang="ts">
	import { settings } from '$lib/stores/settings';
	import { t, setLocale, locale } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { LOCALE_LABELS, SUPPORTED_LOCALES, type LocaleCode } from '$lib/i18n/locales';
	import { ThemeNames, type ThemeName } from '$lib/themes';
	import { SHOW_THEME_PICKER } from '$lib/search/settingsSearch';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import Switch from './Switch.svelte';
	import RadioGroup from './RadioGroup.svelte';

	/** Appearance: language, theme and reduce motion (Accessibility merged in). */
	const page = getSettingsPage();

	const themeOptions = $derived([
		{ value: ThemeNames.LIGHT as ThemeName, label: $t(I18nTags.settings.theme_light) },
		{ value: ThemeNames.DARK as ThemeName, label: $t(I18nTags.settings.theme_dark) },
		{ value: ThemeNames.SYSTEM as ThemeName, label: $t(I18nTags.settings.theme_system) }
	]);

	function changeLocale(event: Event): void {
		const previous = $locale;
		const code = (event.currentTarget as HTMLSelectElement).value as LocaleCode;
		setLocale(code);
		page.notify(() => setLocale(previous));
	}

	function changeTheme(next: ThemeName): void {
		const previous = $settings.themeName;
		settings.setTheme(next);
		page.notify(() => settings.setTheme(previous));
	}

	function setReduceMotion(next: boolean): void {
		settings.setReduceMotion(next);
		page.notify(() => settings.setReduceMotion(!next));
	}
</script>

<SettingsGroup groupId="appearance.display">
	<SettingRow
		id="appearance.language"
		label={$t(I18nTags.settings.choose_language)}
		hint={$t(I18nTags.settings.language_sub)}
	>
		{#snippet control({ labelId, describedBy })}
			<select
				class="select"
				value={$locale}
				onchange={changeLocale}
				aria-labelledby={labelId}
				aria-describedby={describedBy || undefined}
			>
				{#each SUPPORTED_LOCALES as code (code)}
					<option value={code}>{LOCALE_LABELS[code]}</option>
				{/each}
			</select>
		{/snippet}
	</SettingRow>

	{#if SHOW_THEME_PICKER}
		<SettingRow id="appearance.theme" label={$t(I18nTags.settings.theme_label)}>
			{#snippet control({ labelId })}
				<RadioGroup
					name="theme"
					value={$settings.themeName}
					options={themeOptions}
					labelledby={labelId}
					onchange={changeTheme}
				/>
			{/snippet}
		</SettingRow>
	{/if}

	<SettingRow
		id="appearance.reduce_motion"
		label={$t(I18nTags.settings.reduce_motion)}
		hint={$t(I18nTags.settings.reduce_motion_hint)}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={$settings.reduceMotion}
				labelledby={labelId}
				describedby={describedBy}
				onchange={setReduceMotion}
			/>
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
