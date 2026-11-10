/**
 * Theme registry and runtime application.
 *
 * Each preset resolves to the CSS custom properties the components read
 * (`theme.css`), set on <html> at runtime. The pre-hydration copy of each
 * preset lives in `theme.css` so the first paint is already the chosen theme. The picker is in Appearance settings.
 */
import { LIGHT_COLORS, DARK_COLORS, type ThemeColors } from './presets';
import { AREA_COLOURS } from '$lib/areas';

/**
 * Theme names. The name is also what the settings store persists, so an
 * unknown stored value (e.g. a preset that no longer exists) falls back to
 * Light.
 */
export const ThemeNames = {
	LIGHT: 'Light',
	DARK: 'Dark',
	/** Follows the operating system's light/dark preference. Not a preset. */
	SYSTEM: 'System'
} as const;

export type ThemeName = (typeof ThemeNames)[keyof typeof ThemeNames];

/** A theme that has its own preset (everything but System). */
export type PresetThemeName = Exclude<ThemeName, typeof ThemeNames.SYSTEM>;

export interface ThemePreset {
	name: PresetThemeName;
	description: string;
	colors: ThemeColors;
	/** Browser-tab icon for this theme (static/icons). */
	icon: string;
}

/** The built-in presets, in the order shown in the theme picker. */
export const THEME_PRESETS: readonly ThemePreset[] = [
	{
		name: ThemeNames.LIGHT,
		description: 'Light surfaces with blue accents, the default.',
		colors: LIGHT_COLORS,
		icon: '/icons/icon.svg'
	},
	{
		name: ThemeNames.DARK,
		description: 'The same layout on dark surfaces.',
		colors: DARK_COLORS,
		icon: '/icons/icon-dark.svg'
	}
];

/** Fall back to Light for unknown names. */
export function getThemePreset(name: string): ThemePreset {
	return THEME_PRESETS.find((preset) => preset.name === name) ?? THEME_PRESETS[0];
}

export function isThemeName(name: string): name is ThemeName {
	return name === ThemeNames.SYSTEM || THEME_PRESETS.some((preset) => preset.name === name);
}

/** The preset a theme name renders with; System picks by the OS preference. */
export function resolveThemeName(name: ThemeName, prefersDark: boolean): PresetThemeName {
	if (name !== ThemeNames.SYSTEM) return name;
	return prefersDark ? ThemeNames.DARK : ThemeNames.LIGHT;
}

/** Whether the OS asks for a dark colour scheme (false outside the browser). */
export function prefersDarkScheme(): boolean {
	return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Resolve a preset to the CSS custom properties the components read: the
 * exact variable names defined in `src/lib/styles/theme.css` (`--primary`,
 * `--background`, …). This is the port of the old stylepattern color mapping.
 */
export function resolveThemeVariables(name: ThemeName): Record<string, string> {
	const { colors } = getThemePreset(name);
	// Area identities: every area's two tones, from the one
	// map in `$lib/areas`, so a token cannot be added on one side only. The
	// fill carries a white label, the ink is the area's mark on the chrome (the
	// active destination and tab); both are the same hue.
	const areas: Record<string, string> = {};
	for (const [area, { fill, ink }] of Object.entries(colors.areas)) {
		const roles = AREA_COLOURS[area as keyof typeof AREA_COLOURS];
		areas[roles.fill] = fill;
		areas[roles.ink] = ink;
	}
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
		'--border-color': colors.border,
		'--brand-mark': colors.brandMark,
		'--accent-purple': colors.accentPurple,
		'--accent-orange': colors.accentOrange,
		// Area identities: see the loop above.
		...areas,
		'--area-on-fill': colors.areaOnFill,
		'--composer-submit': colors.composerSubmit,
		'--composer-on-fill': colors.composerOnFill,
		// The darken endpoint for `color-mix` steps (the same in both themes).
		'--shade': colors.shade,
		// Chrome surfaces
		'--topbar-bg': colors.topbarBackground,
		'--menubar-bg': colors.menubarBackground,
		'--surface-hover': colors.surfaceHover,
		'--input-bg': colors.inputBackground
	};
}

/**
 * Apply a preset by setting its CSS custom properties on <html>. Browser-only
 * (guarded for SSR, where `document` does not exist). Until this runs, the
 * `theme.css` blocks keep the chosen preset painting (Light by default, Dark
 * when `app.html` saw a Dark session), so hydration changes nothing visible.
 *
 * `data-theme` is what carries `color-scheme`: native scrollbars, date inputs,
 * autofill and the overscroll canvas follow it, and it is the only signal the
 * pre-hydration Dark block reads.
 */
export function applyTheme(themeName: ThemeName): void {
	if (typeof document === 'undefined') return;
	const name = resolveThemeName(themeName, prefersDarkScheme());
	const root = document.documentElement;
	root.dataset.theme = name === ThemeNames.DARK ? 'dark' : 'light';
	for (const [property, value] of Object.entries(resolveThemeVariables(name))) {
		root.style.setProperty(property, value);
	}
	const preset = getThemePreset(name);
	const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
	if (icon) icon.href = preset.icon;
	// The browser's own chrome (a phone's status bar, a PWA title bar) has no
	// CSS form either: it reads this meta, and the topbar is the colour it sits
	// next to.
	const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
	if (themeColor) themeColor.content = preset.colors.topbarBackground;
}