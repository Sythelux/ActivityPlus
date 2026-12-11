import { describe, expect, it } from 'vitest';
import { messages } from './messages';
import { translate } from './index';
import { I18nTags } from './tags';
import { SUPPORTED_LOCALES, type LocaleCode } from './locales';

const W = I18nTags.wrapped;

/** Mastodon's `annual_report.summary.archetype.<value>.name`, copied literally. */
const NAMES: Record<string, Record<string, string>> = {
	en: { lurker: 'The Stoic', booster: 'The Archer', pollster: 'The Wonderer', replier: 'The Butterfly', oracle: 'The Oracle' },
	de: { lurker: 'Unerschütterliche*r', booster: 'Flitzebogen', pollster: 'Grübler*in', replier: 'Schmetterling', oracle: 'Orakel' },
	'zh-cn': { lurker: '吃瓜群众', booster: '转发游侠', pollster: '探求先锋', replier: '社交蝴蝶', oracle: '创作先知' },
	'zh-tw': { lurker: '斯多葛主義信徒', booster: '弓箭手', pollster: '探究者', replier: '花蝴蝶', oracle: '先知' }
};

const VALUES = ['lurker', 'booster', 'pollster', 'replier', 'oracle'] as const;
const name = (v: string) => W[`archetype_${v}_name` as keyof typeof W];
const desc = (v: string) => W[`archetype_${v}_desc` as keyof typeof W];

describe('wrapped archetype strings', () => {
	for (const [locale, names] of Object.entries(NAMES)) {
		it(`${locale} carries Mastodon's names and a line for each`, () => {
			for (const v of VALUES) {
				expect(messages[locale as LocaleCode][name(v)]).toBe(names[v]);
				expect(messages[locale as LocaleCode][desc(v)]).toBeTruthy();
			}
		});
	}
	for (const locale of ['ja', 'zh-hk'] as const) {
		it(`${locale} omits the archetype keys and equals English`, () => {
			for (const v of VALUES) {
				expect(messages[locale][name(v)]).toBeUndefined();
				expect(translate(locale, name(v))).toBe(translate('en', name(v)));
				expect(translate(locale, desc(v))).toBe(translate('en', desc(v)));
			}
		});
	}
});

describe('wrapped page chrome', () => {
	for (const locale of SUPPORTED_LOCALES) {
		it(`${locale} has every page string`, () => {
			for (const [k, tag] of Object.entries(W)) {
				if (k.startsWith('archetype_')) continue;
				expect(messages[locale][tag], `${locale} ${k}`).toBeTruthy();
			}
		});
	}
});
