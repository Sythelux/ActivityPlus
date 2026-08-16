/**
 * Theme registry and runtime application.
 *
 * Ported from `src.bak/themes/index.ts` (ThemeManager) and
 * `src.bak/constant/index.ts` (ThemeNames). The old manager compiled the
 * stylepattern template through `less` and injected a <style> element; the
 * Svelte port instead resolves each preset to the CSS custom properties the
 * app's components already read (`theme.css`) and sets them on <html>.
 */
import {
	BASE_COLORS,
	reference-2013_COLORS,
	DARK_COLORS,
	GREEN_LIGHT_COLORS,
	CUCKOO_HUB_COLORS,
	type ThemeColors
} from './presets';

/** Theme display names, ported from `src.bak/constant/index.ts` (`ThemeNames`). */
export const ThemeNames = {
	reference-2013: 'reference-2013',
	DARK: 'Dark',
	GREEN_LIGHT: 'Green Light',
	CUCKOO_HUB: 'Cuckoo Hub'
} as const;

export type ThemeName = (typeof ThemeNames)[keyof typeof ThemeNames];

export interface ThemePreset {
	name: ThemeName;
	description: string;
	colors: ThemeColors;
}

/** The built-in presets, in the order shown in the theme picker. */
export const THEME_PRESETS: readonly ThemePreset[] = [
	{
		name: ThemeNames.reference-2013,
		description: 'The classic the old network look: light surfaces with red and blue accents.',
		colors: reference-2013_COLORS
	},
	{
		name: ThemeNames.DARK,
		description: 'Dark surfaces with blue and pink accents.',
		colors: DARK_COLORS
	},
	{
		name: ThemeNames.GREEN_LIGHT,
		description: 'The the old network layout with green accents.',
		colors: GREEN_LIGHT_COLORS
	},
	{
		name: ThemeNames.CUCKOO_HUB,
		description: 'Black surfaces with orange accents.',
		colors: CUCKOO_HUB_COLORS
	}
];

/** Fall back to the reference-2013 preset for unknown names (old manager did the same). */
export function getThemePreset(name: string): ThemePreset {
	return THEME_PRESETS.find((preset) => preset.name === name) ?? THEME_PRESETS[0];
}

export function isThemeName(name: string): name is ThemeName {
	return THEME_PRESETS.some((preset) => preset.name === name);
}

/**
 * Resolve a preset to the CSS custom properties the components read, the
 * exact variable names defined in `src/lib/styles/theme.css` (`--primary`,
 * `--background`, …). This is the port of the old stylepattern color mapping.
 */
export function resolveThemeVariables(name: ThemeName): Record<string, string> {
	const { colors } = getThemePreset(name);
	return {
		'--primary': colors.primary,
		'--secondary': colors.secondary,
		'--success': colors.success,
		'--warning': colors.warning,
		'--info': colors.info,
		'--error': colors.error,
		'--alternate-text': colors.alternateText,
		'--track': colors.track,
		'--text': colors.text,
		'--secondary-text': colors.secondaryText,
		'--disabled': colors.disabled,
		'--background': colors.background,
		'--dialog-bg': colors.dialogBackground,
		// Convenience aliases used by components (theme.css derives them the
		// same way for the fallback block).
		'--card-bg': colors.dialogBackground,
		'--border-color': colors.border
	};
}

/**
 * Apply a preset by setting its CSS custom properties on <html>. Browser-only
 * (guarded for SSR, where `document` does not exist). Until this runs, the
 * `:root` fallback block in `theme.css` keeps the the old network default rendering.
 */
export function applyTheme(name: ThemeName): void {
	if (typeof document === 'undefined') return;
	const root = document.documentElement;
	for (const [property, value] of Object.entries(resolveThemeVariables(name))) {
		root.style.setProperty(property, value);
	}
}

// BASE_COLORS re-exported for parity with the old module layout; not used by
// the UI today but useful for building custom presets later.
export { BASE_COLORS };