/**
 * The real backends behind the search executor.
 *
 * Everything here is a small adapter over an existing facade, so the executor
 * stays free of transport and the request rules live in one place:
 *
 * - `fediverse` is ONE request for people, posts and hashtags, whatever subset
 *   the query asked for (`search()` without a type answers all three).
 * - `places` is submit-only: the maps provider forbids per-keystroke load, so
 *   the caller decides when to run (the rail says so while typing).
 * - `events` uses the event provider's own search where it has one and its
 *   listing where it does not.
 * - `groups` resolves an exact handle and otherwise filters the provider
 *   directory, because the Fediverse has no group text-search endpoint.
 *
 * Capability gating is NOT here: the executor drops kinds the profile says the
 * server cannot answer before these run.
 */
import type { Entity } from 'megalodon';
import {
	accountToGroupSuggestion,
	discoverGroups,
	probeGroupCandidates,
	resolveGroupAcct
} from '$lib/api/groups';
import type { PlaceSearchResult } from '$lib/api/places';
import type { PublicEventSummary } from '$lib/api/eventProviders';
import type { GroupSuggestion } from '$lib/api/groups';
import { searchFediverse } from '$lib/api/search';
import { searchPlaces } from '$lib/api/places';
import { searchProviderEvents } from '$lib/api/eventProviders';
import { I18nTags } from '$lib/i18n/tags';
import type { SearchBackends } from './execute';
import { looksLikeHandle } from './query';
import { FEDIVERSE_KINDS, type FediverseKind, type GroupHit } from './types';

type FediverseSearchType = 'accounts' | 'hashtags' | 'statuses';

const TYPE_OF_KIND: Record<FediverseKind, FediverseSearchType> = {
	person: 'accounts',
	post: 'statuses',
	tag: 'hashtags'
};

export interface BackendOptions {
	/** The user's configured providers (Settings → Services). */
	eventProviders?: readonly string[];
	groupProviders?: readonly string[];
	mapsProvider?: string;
	/** Resolve unknown remote handles. Only ever true on explicit submission. */
	resolve?: boolean;
	/**
	 * A fact the person should know about THIS run, e.g. that an event server
	 * has no search so its listing was filtered. Collected by the caller and
	 * shown beside the results rather than hidden.
	 */
	onNotice?: (tag: string) => void;
	/**
	 * Results already shown, for the scoped paging on the results page.
	 * Only a single-kind search can offset: the protocol ignores `offset` on an
	 * unscoped query, which is why the page scopes before it pages.
	 */
	offset?: number;
	/**
	 * Cancels a superseded run. Every backend that can honour it gets the
	 * same signal, so a keystroke that has already been replaced sends nothing:
	 * the raw `gateFetch` paths abort in flight, and the fediverse search is
	 * refused before it starts (megalodon cannot cancel a call once made).
	 */
	signal?: AbortSignal;
}

/**
 * The Fediverse half: one request, narrowed to one type only when the query
 * asked for exactly one of the three kinds (`!person sam` asks for accounts
 * only, which is both cheaper and the server's own scoping).
 */
async function fediverse(
	text: string,
	kinds: readonly FediverseKind[],
	limit: number,
	resolve: boolean,
	offset: number,
	signal?: AbortSignal
): Promise<{ accounts: Entity.Account[]; statuses: Entity.Status[]; hashtags: Entity.Tag[] }> {
	const ordered = FEDIVERSE_KINDS.filter((kind) => kinds.includes(kind));
	const type = ordered.length === 1 ? TYPE_OF_KIND[ordered[0]!] : undefined;
	return searchFediverse(text, { type, limit, resolve, offset: offset > 0 ? offset : undefined, signal });
}

/** Directory listings, shared across runs for five minutes (one request per provider). */
const GROUP_DIRECTORY_TTL_MS = 5 * 60_000;
let groupDirectoryCache: { key: string; at: number; suggestions: GroupSuggestion[] } | null = null;

async function groupDirectory(providers: readonly string[]): Promise<GroupSuggestion[]> {
	const key = providers.join(',');
	if (
		groupDirectoryCache &&
		groupDirectoryCache.key === key &&
		Date.now() - groupDirectoryCache.at <= GROUP_DIRECTORY_TTL_MS
	) {
		return groupDirectoryCache.suggestions;
	}
	const results = await discoverGroups(providers);
	const suggestions = results.flatMap((result) => result.suggestions);
	groupDirectoryCache = { key, at: Date.now(), suggestions };
	return suggestions;
}

/** Drop the cached group directory (provider change / logout). */
export function clearGroupDirectoryCache(): void {
	groupDirectoryCache = null;
}

export function serverBackends(options: BackendOptions = {}): SearchBackends {
	const backends: SearchBackends = {
		fediverse: (text, kinds, limit) =>
			fediverse(text, kinds, limit, Boolean(options.resolve), options.offset ?? 0, options.signal)
	};

	const eventProviders = options.eventProviders ?? [];
	if (eventProviders.length > 0) {
		backends.events = async (term, limit): Promise<PublicEventSummary[]> => {
			const page = Math.floor((options.offset ?? 0) / Math.max(1, limit)) + 1;
			const results = await searchProviderEvents(eventProviders, term, {
				limit,
				page,
				signal: options.signal
			});
			if (results.some((result) => result.filteredListing)) {
				options.onNotice?.(I18nTags.search.note_event_listing);
			}
			return results.flatMap((result) => result.events).slice(0, limit);
		};
	}

	if (options.mapsProvider) {
		const provider = options.mapsProvider;
		backends.places = async (term, limit): Promise<PlaceSearchResult[]> =>
			searchPlaces(provider, term, limit, options.signal);
	}

	const groupProviders = options.groupProviders ?? [];
	if (groupProviders.length > 0) {
		backends.groups = async (term, limit): Promise<GroupHit[]> => {
			// An exact handle is one resolution (cached by `acctCache`), so typing a
			// handle can land on the Group actor itself.
			if (looksLikeHandle(term)) {
				try {
					const account = await resolveGroupAcct(term, options.signal);
					// `account.group` is a HINT, not a gate: many servers leave it null
					// and Mastodon always does, so reading `undefined` as a group showed
					// a person as one. Only the actor document decides, and only
					// when the hint does not already say yes. Submitting a full handle
					// is the documented moment to pay for that extra lookup.
					if (account.group !== true) {
						const probe = await probeGroupCandidates([account.acct || term], options.signal);
						if (probe.confirmedNotGroup.length > 0) {
							options.onNotice?.(I18nTags.search.note_not_a_group);
							return [];
						}
						if (probe.found.length === 0) {
							// Could not tell (WebFinger down, authorised-fetch-only actor):
							// not the same answer as "a person", so it is reported as one.
							options.onNotice?.(I18nTags.search.note_group_unresolved);
							return [];
						}
						return probe.found.map((actor) => ({
							group: accountToGroupSuggestion(actor),
							account: actor
						}));
					}
					return [{ group: accountToGroupSuggestion(account), account }];
				} catch {
					options.onNotice?.(I18nTags.search.note_group_unresolved);
					return [];
				}
			}

			// No group text-search endpoint exists, so a keyword filters the
			// provider directories instead. Cached, because it is one request per
			// provider and the panel must not fan out per keystroke.
			const suggestions = await groupDirectory(groupProviders);
			options.onNotice?.(I18nTags.search.note_group_directory);
			const needle = term.trim().toLowerCase();
			const filtered = needle
				? suggestions.filter(
						(group) =>
							group.name.toLowerCase().includes(needle) ||
							group.acct.toLowerCase().includes(needle)
					)
				: suggestions;
			return filtered.slice(0, limit).map((group) => ({ group, account: null }));
		};
	}

	return backends;
}
