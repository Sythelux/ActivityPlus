/**
 * Message catalog registry: one entry per shipped locale. Catalog keys are
 * the flat `I18nTags` values, identical to the old Vue app so the six
 * catalogs map 1:1.
 */
import type { LocaleCode } from '../locales';
import en from './en';
import de from './de';
import ja from './ja';
import zhCN from './zh-cn';
import zhHK from './zh-hk';
import zhTW from './zh-tw';

export type Messages = Record<string, string>;

export const messages: Record<LocaleCode, Messages> = {
	en,
	de,
	ja,
	'zh-cn': zhCN,
	'zh-hk': zhHK,
	'zh-tw': zhTW
};