/**
 * The search feature's shared vocabulary.
 *
 * Pure types only: the parser, the executor, the capability profile and every
 * surface agree on these shapes, and none of them imports Svelte or the
 * network, so the search rules stay testable without a DOM.
 */
import type { Entity } from 'megalodon';
import type { PlaceSearchResult } from '$lib/api/places';
import type { GroupSuggestion } from '$lib/api/groups';
import type { PublicEventSummary } from '$lib/api/eventProviders';

/** The result kinds the box can return. A `!sigil` narrows to one or more. */
export type SearchKind = 'person' | 'post' | 'tag' | 'event' | 'place' | 'group';

/**
 * Every kind, in result order: people, then posts, then hashtags, then the
 * kinds the Fediverse has no text search for. The order is also the order the
 * panel and the results page group their headings in.
 */
export const SEARCH_KINDS: readonly SearchKind[] = ['person', 'post', 'tag', 'event', 'place', 'group'];

/** The kinds one `search()` request answers, on every server that has one. */
export type FediverseKind = Extract<SearchKind, 'person' | 'post' | 'tag'>;

export const FEDIVERSE_KINDS: readonly FediverseKind[] = ['person', 'post', 'tag'];

export function isFediverseKind(kind: SearchKind): kind is FediverseKind {
	return kind === 'person' || kind === 'post' || kind === 'tag';
}

/** What one kind answered with: `ok` for a reply, or why there is none. */
export type KindStatus = 'ok' | 'unsupported' | 'rate-limited' | 'error';

export interface PersonResult {
	kind: 'person';
	account: Entity.Account;
}

export interface PostResult {
	kind: 'post';
	status: Entity.Status;
}

export interface TagResult {
	kind: 'tag';
	tag: Entity.Tag;
}

export interface EventResult {
	kind: 'event';
	event: PublicEventSummary;
}

export interface PlaceResult {
	kind: 'place';
	place: PlaceSearchResult;
}

export interface GroupResult {
	kind: 'group';
	group: GroupSuggestion;
	/** The resolved Group actor, when the handle resolved (links to the group page). */
	account: Entity.Account | null;
}

/** One group hit from a backend: a directory row, or a resolved Group actor. */
export interface GroupHit {
	group: GroupSuggestion;
	account: Entity.Account | null;
}

/** One hit in the lake. Discriminated on `kind`, so a tile builder can switch. */
export type SearchResult =
	| PersonResult
	| PostResult
	| TagResult
	| EventResult
	| PlaceResult
	| GroupResult;

/**
 * What the executor returns: the merged hits, one status per kind, and WHICH
 * kinds the server had more of than fit here (so the panel can say "more
 * people on the results page" rather than one vague line for everything).
 */
export interface SearchResultSet {
	results: SearchResult[];
	status: Record<SearchKind, KindStatus>;
	/** Kinds that were cut because more were available; empty when nothing was. */
	truncated: SearchKind[];
}

/** Mastodon's eight operators. The catalogue defines what each accepts. */
export type PrefixName =
	| 'has'
	| 'is'
	| 'language'
	| 'from'
	| 'before'
	| 'after'
	| 'during'
	| 'in';

export const ALL_PREFIXES: readonly PrefixName[] = [
	'has',
	'is',
	'language',
	'from',
	'before',
	'after',
	'during',
	'in'
];

/**
 * How this server parses a query. Mastodon understands the eight prefixes;
 * Akkoma/Pleroma use Postgres websearch syntax (phrases, `-`, `or`); GoToSocial
 * understands `from:` and nothing else; Pixelfed has no status search at all.
 */
export type SearchSyntax = 'mastodon' | 'websearch' | 'from-only' | 'plain';

/** Can this server answer for this kind at all, and why not when it cannot. */
export interface KindCapability {
	available: boolean;
	/** i18n tag naming the reason, shown next to the greyed entry. */
	reasonTag?: string;
	/** i18n tag for a limitation that still allows the kind (own posts only). */
	noteTag?: string;
}

/**
 * What one server variant can answer. Built by `capabilities.ts` from a static
 * profile plus a cached full-text probe; `fullText: null` means "not known
 * yet", which never blocks a search.
 */
export interface SearchProfile {
	software: string;
	fullText: boolean | null;
	syntax: SearchSyntax;
	/** Prefixes this server understands; the parser strips the rest. */
	forwardedPrefixes: readonly PrefixName[];
	kinds: Record<SearchKind, KindCapability>;
}

/** Every kind available, no capability knowledge: the optimistic default. */
export function optimisticProfile(software = 'unknown'): SearchProfile {
	const kinds = {} as Record<SearchKind, KindCapability>;
	for (const kind of SEARCH_KINDS) kinds[kind] = { available: true };
	return { software, fullText: null, syntax: 'mastodon', forwardedPrefixes: ALL_PREFIXES, kinds };
}
