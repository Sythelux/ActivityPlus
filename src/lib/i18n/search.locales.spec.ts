/**
 * Search strings exist in every shipped locale (issue #85).
 *
 * The feature's copy is part of the feature: a search surface that falls back to
 * English in Japanese is not finished. This asserts the whole `search` namespace
 * plus the Places link, in all six catalogs, so a new key cannot land English-only.
 */
import { describe, expect, it } from 'vitest';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

function searchTags(): string[] {
	const tags = Object.values(I18nTags.search);
	return [...tags, I18nTags.places.search_global];
}

describe('search strings', () => {
	it('has no duplicate catalogue keys', () => {
		const tags = searchTags();
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('resolves in every shipped locale', () => {
		const missing: string[] = [];
		for (const locale of SUPPORTED_LOCALES) {
			const catalog = messages[locale];
			for (const tag of searchTags()) {
				if (!catalog[tag]) missing.push(`${locale}:${tag}`);
			}
		}
		expect(missing).toEqual([]);
	});
});
