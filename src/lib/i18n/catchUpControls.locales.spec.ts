import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from './locales';
import { messages } from './messages';
import { I18nTags } from './tags';

const keys = [
	'controls_label', 'facets_label', 'facet_all', 'facet_original', 'facet_reply', 'facet_boost',
	'facet_empty', 'sort_label', 'sort_date', 'sort_replies', 'sort_likes', 'sort_boosts',
	'sort_density', 'sort_asc', 'sort_desc', 'group_label', 'group_none', 'group_authors',
	'reset', 'reset_title', 'order_changed'
] as const;

describe('catch-up controls strings', () => {
	for (const locale of SUPPORTED_LOCALES) {
		it(`${locale} has every control string`, () => {
			for (const key of keys) {
				const tag = I18nTags.catchUp[key];
				expect(messages[locale][tag], `${locale} ${tag}`).toBeTruthy();
			}
		});
	}
});
