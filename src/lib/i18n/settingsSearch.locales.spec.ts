/**
 * The Settings search surface's copy exists in every shipped locale.
 *
 * The strip's magnifier is the only way into the cross-category search, so its
 * surface is the whole search affordance in Settings: a field, a clear, a
 * close, an empty result and a count. Same rule and same shape as
 * `search.locales.spec.ts`, every tag the surface renders must resolve in all
 * six catalogs. The surface moved out of the side card, so these tags are
 * checked here rather than left to the older settings translation debt around
 * them.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

/** Every tag the cross-category search row and its results render. */
function settingsSearchSurfaceTags(): string[] {
	return [
		// The strip action's accessible name.
		I18nTags.settings.search_aria,
		// The field and its one button are SearchField's filter copy.
		I18nTags.filter.label,
		I18nTags.filter.clear,
		I18nTags.filter.close,
		// Empty result and the live count.
		I18nTags.settings.search_no_matches,
		I18nTags.settings.search_count
	];
}

describe('settings search strings', () => {
	it('has no duplicate catalogue keys', () => {
		const tags = settingsSearchSurfaceTags();
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('resolves in every shipped locale', () => {
		const missing: string[] = [];
		for (const locale of SUPPORTED_LOCALES) {
			const catalog = messages[locale];
			for (const tag of settingsSearchSurfaceTags()) {
				if (!catalog[tag]) missing.push(`${locale}:${tag}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it('does not fall back to English for the field or the close control', () => {
		for (const key of [I18nTags.filter.label, I18nTags.filter.close]) {
			const english = translate('en', key);
			const fallingBack = SUPPORTED_LOCALES.filter(
				(locale) => locale !== 'en' && translate(locale, key) === english
			);
			expect(fallingBack, key).toEqual([]);
		}
	});
});
