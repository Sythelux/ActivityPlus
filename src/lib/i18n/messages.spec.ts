/**
 * i18n consistency spec: dependency-free so it type-checks under
 * `pnpm check` today and can be picked up by Vitest when the project wires
 * up a test runner (see AGENTS.md: "pnpm test: not yet wired up").
 *
 * Run later with: `pnpm vitest run src/lib/i18n/messages.spec.ts` (once
 * Vitest is added).
 */
import { describe, it, expect } from 'vitest';
import { translate } from './index';
import { I18nLocales } from './locales';
import { messages } from './messages';
import { I18nTags } from './tags';

describe('i18n translate', () => {
	it('returns the English string for en', () => {
		expect(translate(I18nLocales.EN, I18nTags.drawer.home)).toBe('Home');
		expect(translate(I18nLocales.EN, I18nTags.drawer.settings)).toBe('Settings');
	});

	it('returns the localized string for a translated locale', () => {
		expect(translate(I18nLocales.JA, I18nTags.drawer.home)).toBe('ホーム');
		expect(translate(I18nLocales.DE, I18nTags.drawer.home)).toBe('Übersicht');
		expect(translate(I18nLocales.ZH_CN, I18nTags.drawer.home)).toBe('主页');
	});

	it('falls back to English when the locale lacks the key', () => {
		// `lists_title` exists in en but not in the de catalog.
		expect(translate(I18nLocales.DE, I18nTags.lists.title)).toBe('Lists');
		expect(translate(I18nLocales.JA, 'settings_appearance')).toBe('Appearance');
	});

	it('returns the key itself when no catalog has it', () => {
		expect(translate(I18nLocales.EN, 'no_such_key_anywhere')).toBe('no_such_key_anywhere');
	});

	it('interpolates {name} placeholders', () => {
		expect(translate(I18nLocales.EN, I18nTags.profile.loading, { acct: 'syd@example.com' })).toBe(
			'Loading @syd@example.com…'
		);
	});

	it('picks the singular/plural form by count (pipe syntax)', () => {
		const key = I18nTags.timeLines.new_message_notice;
		expect(translate(I18nLocales.EN, key, { count: 1 })).toBe('1 new post');
		expect(translate(I18nLocales.EN, key, { count: 5 })).toBe('5 new posts');
	});

	it('handles an unknown locale like the fallback locale', () => {
		expect(translate('xx' as never, I18nTags.drawer.home)).toBe('Home');
	});
});

describe('catalog consistency', () => {
	const enKeys = Object.keys(messages[I18nLocales.EN]);

	it('every non-English key exists in English (fallback is complete)', () => {
		for (const locale of [I18nLocales.DE, I18nLocales.JA, I18nLocales.ZH_CN, I18nLocales.ZH_HK, I18nLocales.ZH_TW]) {
			for (const key of Object.keys(messages[locale])) {
				expect(enKeys).toContain(key);
			}
		}
	});

	it('names the booster facepile in all six catalogs, without an em dash', () => {
		// The label sits on every boosted card, so it is not allowed to fall back
		// to English in five locales, and the copy rule holds for it too.
		const key = I18nTags.statusCard.boosted_by_prefix;
		for (const [locale, catalog] of Object.entries(messages)) {
			const label = catalog[key];
			expect(label, locale).toBeTruthy();
			expect(label, locale).not.toContain('\u2014');
		}
	});

	it('every I18nTags key resolves to a string in every locale', () => {
		const tagKeys: string[] = [];
		const walk = (obj: Record<string, unknown>): void => {
			for (const value of Object.values(obj)) {
				if (typeof value === 'string') tagKeys.push(value);
				else if (typeof value === 'object' && value !== null) walk(value as Record<string, unknown>);
			}
		};
		walk(I18nTags as unknown as Record<string, unknown>);
		for (const key of tagKeys) {
			for (const locale of Object.keys(messages) as Array<keyof typeof messages>) {
				expect(typeof translate(locale, key)).toBe('string');
			}
		}
	});
});