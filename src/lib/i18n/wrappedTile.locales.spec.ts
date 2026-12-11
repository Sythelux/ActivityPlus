import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from './locales';
import { messages } from './messages';
import { I18nTags } from './tags';

describe('wrapped tile strings', () => {
	for (const locale of SUPPORTED_LOCALES) {
		it(`${locale} has every tile and setting string`, () => {
			for (const [k, tag] of Object.entries(I18nTags.wrapped).filter(([k]) => k.startsWith('tile_'))) expect(messages[locale][tag], `${locale} ${tag}`).toBeTruthy();
			for (const key of ['wrapped_tile', 'wrapped_tile_hint', 'wrapped_tile_restore', 'wrapped_tile_shown', 'search_kw_wrapped_tile'] as const)
				expect(messages[locale][I18nTags.settings[key]], `${locale} ${key}`).toBeTruthy();
		});
		it(`${locale} keeps the {year} placeholder in the title and the dismiss label`, () => {
			expect(messages[locale][I18nTags.wrapped.tile_title]).toContain('{year}');
			expect(messages[locale][I18nTags.wrapped.tile_dismiss]).toContain('{year}');
		});
	}
});
