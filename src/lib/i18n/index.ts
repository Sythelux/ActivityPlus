/**
 * Internationalization core, a Svelte-idiomatic replacement for the old
 * Vue app's `vue-i18n` setup (`src.bak/i18n/index.ts`), with NO vue-i18n
 * dependency.
 *
 * How it works:
 * - `locale` is a Svelte store DERIVED from the settings store (the locale
 *   is persisted there under `cuckooLocale`, legacy fallback `locale`).
 *   Components read it with the `$locale` subscription syntax, so they
 *   re-render whenever the language changes.
 * - `t` is a store whose value is a translate function: `$t(key, params)`.
 *   Being store-backed, `$t` re-resolves on locale change, the standard
 *   svelte-i18n pattern. In plain TS modules (no `$` sugar) use
 *   `get(t)(key, params)`.
 * - Lookup: the active catalog first, then English (the fallback locale,
 *   same as the old app), then the key itself.
 * - Interpolation: `{name}` placeholders are replaced from `params`.
 * - Pluralization: a `' | '`-separated message (vue-i18n style) picks the
 *   first form for `count === 1` and the second otherwise, matching the
 *   old catalogs' singular/plural usage.
 * - `setLocale(next)` persists the choice through the settings store.
 */
import { derived, get } from 'svelte/store';
import { settings } from '$lib/stores/settings';
import { messages, type Messages } from './messages';
import { FALLBACK_LOCALE, isLocaleCode, type LocaleCode } from './locales';

export type TranslateParams = Record<string, string | number>;

export interface TranslateFunction {
	(key: string, params?: TranslateParams): string;
}

/** Current locale, derived from the persisted settings store. */
export const locale = derived(settings, ($settings) =>
	isLocaleCode($settings.locale) ? $settings.locale : FALLBACK_LOCALE
);

/** Persist a new locale through the settings store (localStorage). */
export function setLocale(next: LocaleCode): void {
	settings.setLocale(next);
}

function resolvePlural(text: string, count: number | undefined): string {
	if (count === undefined) return text;
	const forms = text.split(' | ');
	return forms.length > 1 ? (count === 1 ? forms[0] : forms[1]) : text;
}

function interpolate(text: string, params: TranslateParams | undefined): string {
	if (!params) return text;
	let out = text;
	for (const [name, value] of Object.entries(params)) {
		out = out.replaceAll(`{${name}}`, String(value));
	}
	return out;
}

/**
 * Pure lookup used by both the store-backed `t` and anything that needs a
 * one-off translation outside a component (e.g. browser notifications).
 */
export function translate(
	code: LocaleCode,
	key: string,
	params?: TranslateParams
): string {
	const table: Messages = messages[code] ?? messages[FALLBACK_LOCALE];
	let text = table[key] ?? messages[FALLBACK_LOCALE][key] ?? key;
	text = resolvePlural(text, params && typeof params.count === 'number' ? params.count : undefined);
	return interpolate(text, params);
}

/**
 * Store-backed translate function. In .svelte components use `$t(key, params)`
 * (re-renders on locale change); in plain modules use `get(t)(key, params)`.
 */
export const t = derived(locale, ($locale) => (key: string, params?: TranslateParams) =>
	translate($locale, key, params)
);

/** One-off translation for the current locale (non-reactive, event-time). */
export function translateCurrent(key: string, params?: TranslateParams): string {
	return translate(get(locale), key, params);
}