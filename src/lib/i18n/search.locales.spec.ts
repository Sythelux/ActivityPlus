/**
 * Search strings exist in every shipped locale (issue #85).
 *
 * The feature's copy is part of the feature: a search surface that falls back to
 * English in Japanese is not finished. This asserts the whole `search` namespace
 * AND the tags the search surfaces borrow from other namespaces, in all six
 * catalogs, so a new key cannot land English-only.
 *
 * The borrowed tags are the reason this spec used to pass while the field's
 * placeholder was English in five locales: `drawer_search_placeholder` lives in
 * the `drawer` namespace, and checking only `I18nTags.search` never saw it. A
 * tag a search surface renders belongs in `searchSurfaceTags()` below, whatever
 * namespace it is filed under.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

/** Every tag a search surface renders: the box, the panel, the rail, the page. */
function searchSurfaceTags(): string[] {
	return [
		...Object.values(I18nTags.search),
		// SearchBox: the field's placeholder and its aria-label.
		I18nTags.drawer.search_placeholder,
		// SearchLake and the /search scope tabs: two long-standing headings.
		I18nTags.drawer.search_result_people_label,
		I18nTags.drawer.search_result_hashtag_label,
		// The Places surface's link into the search.
		I18nTags.places.search_global
	];
}

describe('search strings', () => {
	it('has no duplicate catalogue keys', () => {
		const tags = searchSurfaceTags();
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('resolves in every shipped locale', () => {
		const missing: string[] = [];
		for (const locale of SUPPORTED_LOCALES) {
			const catalog = messages[locale];
			for (const tag of searchSurfaceTags()) {
				if (!catalog[tag]) missing.push(`${locale}:${tag}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it('does not fall back to English for the field placeholder', () => {
		const key = I18nTags.drawer.search_placeholder;
		const english = translate('en', key);
		const fallingBack = SUPPORTED_LOCALES.filter(
			(locale) => locale !== 'en' && translate(locale, key) === english
		);
		expect(fallingBack).toEqual([]);
	});
});
