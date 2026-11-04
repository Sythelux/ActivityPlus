/**
 * The area filter's copy exists in every shipped locale.
 *
 * The strip's magnifier and the row it opens are the whole filter affordance in
 * an area, and the three `filter_*` strings belong to the control rather than to
 * the area, so every area says the same thing, and none of them may fall back
 * to English. Same shape as `settingsSearch.locales.spec.ts`: one list of the
 * tags the surface renders, checked against all six catalogs.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

/** Every tag the filter row and its magnifier render, plus a surface's empty result. */
function areaFilterSurfaceTags(): string[] {
	return [
		// The field's placeholder and accessible name, and the magnifier's label.
		I18nTags.filter.label,
		// The one button: clears the query, then closes the row.
		I18nTags.filter.clear,
		I18nTags.filter.close,
		// A place the filter removed is not a place that does not exist.
		I18nTags.places.no_matches
	];
}

describe('area filter strings', () => {
	it('has no duplicate catalogue keys', () => {
		const tags = areaFilterSurfaceTags();
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('resolves in every shipped locale', () => {
		const missing: string[] = [];
		for (const locale of SUPPORTED_LOCALES) {
			const catalog = messages[locale];
			for (const tag of areaFilterSurfaceTags()) {
				if (!catalog[tag]) missing.push(`${locale}:${tag}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it('does not fall back to English for the label or the close control', () => {
		for (const key of [I18nTags.filter.label, I18nTags.filter.close]) {
			const english = translate('en', key);
			const fallingBack = SUPPORTED_LOCALES.filter(
				(locale) => locale !== 'en' && translate(locale, key) === english
			);
			expect(fallingBack, key).toEqual([]);
		}
	});

	it('keeps the surface copy free of an em dash', () => {
		for (const [locale, catalog] of Object.entries(messages)) {
			for (const tag of areaFilterSurfaceTags()) {
				expect(catalog[tag], `${locale}:${tag}`).not.toContain('\u2014');
			}
		}
	});
});
