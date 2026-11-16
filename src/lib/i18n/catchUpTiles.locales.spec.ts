import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from './locales';
import { messages } from './messages';
import { I18nTags } from './tags';

const catchUp = [
	'list_title', 'list_summary', 'people_label', 'face_label', 'people_more', 'people_less',
	'gear_label', 'window_prompt', 'trending_title', 'trending_count',
	'across_title', 'across_body', 'across_body_more', 'across_link', 'across_dismiss'
] as const;
const settings = [
	'catch_up_across', 'catch_up_across_hint', 'catch_up_across_restore', 'catch_up_across_shown',
	'search_kw_catch_up_tile'
] as const;

describe('catch-up tile strings', () => {
	for (const locale of SUPPORTED_LOCALES) {
		it(`${locale} has every tile and setting string`, () => {
			for (const key of catchUp) expect(messages[locale][I18nTags.catchUp[key]], `${locale} ${key}`).toBeTruthy();
			for (const key of settings) expect(messages[locale][I18nTags.settings[key]], `${locale} ${key}`).toBeTruthy();
		});
	}
});
