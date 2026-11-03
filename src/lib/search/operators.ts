/**
 * The operator catalogue.
 *
 * One table of every prefix and sigil: its label, its description, its group,
 * the values it accepts and the capability it needs. The parser validates
 * against it, the sheet and the rail render from it, the tests assert it and the
 * wiki page is generated from it, so the documented operator list cannot drift
 * from the implemented one.
 *
 * Scope is Mastodon's own language only. Folklore operators (`is:favourite`,
 * `is:reblog`, `is:bookmark`, `is:mention`, `in:favourites`, any `type:`) are
 * NOT in this table, so no surface can offer them.
 */
import { I18nTags } from '$lib/i18n/tags';
import type { PrefixName, SearchKind } from './types';

export type OperatorGroup = 'content' | 'author' | 'time' | 'scope';

export type OperatorValueKind = 'choice' | 'handle' | 'date' | 'language' | 'term';

export interface OperatorDef {
	name: PrefixName;
	/** i18n tag for the one-word label in the sheet/rail. */
	labelTag: string;
	/** i18n tag for what the operator does. */
	descriptionTag: string;
	/** i18n tag naming the group it belongs to. */
	group: OperatorGroup;
	/**
	 * The values offered while typing after the prefix. Fixed sets only; `null`
	 * means the value is open (a handle, a date, a language code).
	 */
	values: readonly string[] | null;
	valueKind: OperatorValueKind;
	example: string;
	/** True when the operator needs the server's status full-text search. */
	needsFullText: boolean;
}

export const OPERATOR_GROUPS: readonly OperatorGroup[] = ['content', 'author', 'time', 'scope'];

export const OPERATOR_GROUP_TAGS: Record<OperatorGroup, string> = {
	content: I18nTags.search.group_content,
	author: I18nTags.search.group_author,
	time: I18nTags.search.group_time,
	scope: I18nTags.search.group_scope
};

/** The property values the protocol actually supports, per operator. */
export const HAS_VALUES = ['media', 'image', 'video', 'audio', 'poll', 'link', 'embed'] as const;
export const IS_VALUES = ['sensitive', 'reply', 'quote'] as const;
export const IN_VALUES = ['all', 'library', 'public'] as const;

/**
 * `has:` and `is:` are the same filter in the protocol; both are accepted and
 * the catalogue keeps them side by side so the rail does not imply a
 * distinction that does not exist.
 */
export const OPERATORS: readonly OperatorDef[] = [
	{
		name: 'has',
		labelTag: I18nTags.search.op_has,
		descriptionTag: I18nTags.search.op_has_desc,
		group: 'content',
		values: HAS_VALUES,
		valueKind: 'choice',
		example: 'has:media',
		needsFullText: true
	},
	{
		name: 'is',
		labelTag: I18nTags.search.op_is,
		descriptionTag: I18nTags.search.op_is_desc,
		group: 'content',
		values: IS_VALUES,
		valueKind: 'choice',
		example: 'is:reply',
		needsFullText: true
	},
	{
		name: 'from',
		labelTag: I18nTags.search.op_from,
		descriptionTag: I18nTags.search.op_from_desc,
		group: 'author',
		values: null,
		valueKind: 'handle',
		example: 'from:me',
		needsFullText: true
	},
	{
		name: 'language',
		labelTag: I18nTags.search.op_language,
		descriptionTag: I18nTags.search.op_language_desc,
		group: 'author',
		values: null,
		valueKind: 'language',
		example: 'language:de',
		needsFullText: true
	},
	{
		name: 'before',
		labelTag: I18nTags.search.op_before,
		descriptionTag: I18nTags.search.op_before_desc,
		group: 'time',
		values: null,
		valueKind: 'date',
		example: 'before:2026-01-31',
		needsFullText: true
	},
	{
		name: 'after',
		labelTag: I18nTags.search.op_after,
		descriptionTag: I18nTags.search.op_after_desc,
		group: 'time',
		values: null,
		valueKind: 'date',
		example: 'after:2026-01-01',
		needsFullText: true
	},
	{
		name: 'during',
		labelTag: I18nTags.search.op_during,
		descriptionTag: I18nTags.search.op_during_desc,
		group: 'time',
		values: null,
		valueKind: 'date',
		example: 'during:2026-01',
		needsFullText: true
	},
	{
		name: 'in',
		labelTag: I18nTags.search.op_in,
		descriptionTag: I18nTags.search.op_in_desc,
		group: 'scope',
		values: IN_VALUES,
		valueKind: 'choice',
		example: 'in:library',
		needsFullText: false
	}
];

export const OPERATOR_BY_NAME = new Map<PrefixName, OperatorDef>(
	OPERATORS.map((operator) => [operator.name, operator])
);

export function isKnownPrefix(name: string): name is PrefixName {
	return OPERATOR_BY_NAME.has(name as PrefixName);
}

export function operatorDef(name: PrefixName): OperatorDef {
	const def = OPERATOR_BY_NAME.get(name);
	if (!def) throw new Error(`Unknown search operator "${name}"`);
	return def;
}

/** Fixed values offered for a prefix; empty for the open-ended ones. */
export function operatorValues(name: PrefixName): readonly string[] {
	return operatorDef(name).values ?? [];
}

/** Whether a typed value is one the protocol supports for this prefix. */
export function operatorValueAllowed(name: PrefixName, value: string): boolean {
	const def = operatorDef(name);
	if (!def.values) return value.length > 0;
	return def.values.includes(value.toLowerCase());
}

/** Operators grouped for the sheet, in catalogue order. */
export function operatorsByGroup(): Array<{ group: OperatorGroup; operators: OperatorDef[] }> {
	return OPERATOR_GROUPS.map((group) => ({
		group,
		operators: OPERATORS.filter((operator) => operator.group === group)
	})).filter((entry) => entry.operators.length > 0);
}

/**
 * The operator table scoped to the kinds a query narrowed to: the
 * operators narrow POSTS, so a query that asked for people, hashtags, events,
 * places or groups has no use for them and offering them is noise. No kinds
 * means every kind, which keeps the full table for an empty or unscoped query.
 */
export function operatorsForKinds(
	kinds: readonly SearchKind[]
): Array<{ group: OperatorGroup; operators: OperatorDef[] }> {
	if (kinds.length === 0 || kinds.includes('post')) return operatorsByGroup();
	return [];
}

/** The sigil rows scoped to the kinds a query narrowed to. */
export function sigilsForKinds(kinds: readonly SearchKind[]): SigilDef[] {
	if (kinds.length === 0) return [...SIGILS];
	const wanted = new Set(kinds);
	return SIGILS.filter((sigil) => wanted.has(sigil.kind));
}

/**
 * A sigil: a client-side kind filter, never forwarded to the server. A bare
 * sigil means "browse this kind", not "search for the sigil word".
 */
export interface SigilDef {
	kind: SearchKind;
	sigil: string;
	labelTag: string;
	descriptionTag: string;
}

export const SIGILS: readonly SigilDef[] = [
	{
		kind: 'person',
		sigil: '!person',
		labelTag: I18nTags.search.sigil_person,
		descriptionTag: I18nTags.search.sigil_person_desc
	},
	{
		kind: 'post',
		sigil: '!post',
		labelTag: I18nTags.search.sigil_post,
		descriptionTag: I18nTags.search.sigil_post_desc
	},
	{
		kind: 'tag',
		sigil: '!tag',
		labelTag: I18nTags.search.sigil_tag,
		descriptionTag: I18nTags.search.sigil_tag_desc
	},
	{
		kind: 'event',
		sigil: '!event',
		labelTag: I18nTags.search.sigil_event,
		descriptionTag: I18nTags.search.sigil_event_desc
	},
	{
		kind: 'place',
		sigil: '!place',
		labelTag: I18nTags.search.sigil_place,
		descriptionTag: I18nTags.search.sigil_place_desc
	},
	{
		kind: 'group',
		sigil: '!group',
		labelTag: I18nTags.search.sigil_group,
		descriptionTag: I18nTags.search.sigil_group_desc
	}
];

export const SIGIL_BY_KIND = new Map<SearchKind, SigilDef>(SIGILS.map((sigil) => [sigil.kind, sigil]));
