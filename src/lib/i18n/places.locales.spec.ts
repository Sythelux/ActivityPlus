/**
 * Places strings exist in every shipped locale.
 *
 * Every `places_*` key resolves in all six catalogs, no non-English locale
 * falls back to the English sentence, placeholders match English, and no
 * string carries an em-dash.
 */
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from './locales';
import { messages } from './messages';

const EN = messages.en as Record<string, string>;
const placesKeys = Object.keys(EN).filter((k) => k.startsWith('places_'));
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
const others = SUPPORTED_LOCALES.filter((l) => l !== 'en');

/** Short labels that legitimately read the same as English in a locale. */
const SAME_AS_ENGLISH_OK = new Set(['places_score_stars']);
const isSentence = (s: string) => s.split(/\s+/).length >= 3;

describe('places strings', () => {
	it('has the expected key set', () => {
		expect(placesKeys.length).toBe(75);
	});

	for (const locale of SUPPORTED_LOCALES) {
		const cat = messages[locale] as Record<string, string>;

		it(`${locale} resolves every places_* key`, () => {
			for (const k of placesKeys) expect(cat[k], `${locale} ${k}`).toBeTruthy();
		});

		it(`${locale} keeps the placeholders of English`, () => {
			for (const k of placesKeys) {
				expect(placeholders(cat[k]), `${locale} ${k}`).toBe(placeholders(EN[k]));
			}
		});

		it(`${locale} has no em-dash`, () => {
			for (const k of placesKeys) expect(cat[k], `${locale} ${k}`).not.toContain(String.fromCharCode(0x2014));
		});
	}

	for (const locale of others) {
		it(`${locale} does not return English for sentence-length strings`, () => {
			const cat = messages[locale] as Record<string, string>;
			const same = placesKeys.filter(
				(k) => !SAME_AS_ENGLISH_OK.has(k) && isSentence(EN[k]) && cat[k] === EN[k]
			);
			expect(same).toEqual([]);
		});

		it(`${locale} translates the Places page copy`, () => {
			const cat = messages[locale] as Record<string, string>;
			for (const k of ['page_empty_no_places_title', 'page_empty_no_reviews_title', 'page_empty_place_photos_hint']) {
				expect(cat[k], `${locale} ${k}`).not.toBe(EN[k]);
			}
		});
	}
});
