/**
 * Locale registry, ported from the old Vue app's `src.bak/constant/i18n.ts`
 * (`I18nLocales`) and `src.bak/i18n/index.ts` (locale list + fallback).
 *
 * Kept dependency-free so the settings store can validate a stored locale
 * without importing the whole i18n module (which would create a cycle:
 * the i18n store is derived from settings).
 */

export const I18nLocales = {
	EN: 'en',
	JA: 'ja',
	DE: 'de',
	ZH_CN: 'zh-cn',
	ZH_HK: 'zh-hk',
	ZH_TW: 'zh-tw'
} as const;

export type LocaleCode = (typeof I18nLocales)[keyof typeof I18nLocales];

/** The fallback locale used for missing keys (same as the old app). */
export const FALLBACK_LOCALE: LocaleCode = I18nLocales.EN;

/** All catalogs shipped with the app, in the old app's order. */
export const SUPPORTED_LOCALES: readonly LocaleCode[] = [
	I18nLocales.EN,
	I18nLocales.DE,
	I18nLocales.JA,
	I18nLocales.ZH_CN,
	I18nLocales.ZH_HK,
	I18nLocales.ZH_TW
];

/** Native-language display names, used by the language switcher. */
export const LOCALE_LABELS: Record<LocaleCode, string> = {
	[I18nLocales.EN]: 'English',
	[I18nLocales.DE]: 'Deutsch',
	[I18nLocales.JA]: '日本語',
	[I18nLocales.ZH_CN]: '简体中文',
	[I18nLocales.ZH_HK]: '繁體中文（香港）',
	[I18nLocales.ZH_TW]: '繁體中文（台灣）'
};

export function isLocaleCode(value: unknown): value is LocaleCode {
	return SUPPORTED_LOCALES.includes(value as LocaleCode);
}