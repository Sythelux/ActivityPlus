/**
 * The event-provider facade: one place that knows which
 * backend serves which software, so callers never branch on `EventSoftware`
 * themselves. See `./types.ts` for why this exists and what's tested.
 */
import { isMobilizon, type EventSoftware } from '../events';
import type { EventProviderBackend, PublicEventSummary } from './types';
import { mobilizonProvider } from './mobilizon';
import { gancioProvider } from './gancio';

export type { EventProviderBackend, PublicEventSummary, PublicEventPage } from './types';

const backends: Record<EventSoftware, EventProviderBackend> = {
	mobilizon: mobilizonProvider,
	gancio: gancioProvider
};

export function getEventProviderBackend(software: EventSoftware): EventProviderBackend {
	return backends[software];
}

export interface ProviderEventsResult {
	domain: string;
	events: PublicEventSummary[];
	/** Set when the domain isn't a supported event server, or listed nothing. */
	error: string | null;
	hasMore: boolean;
}

const EVENTS_PER_PROVIDER = 12;

/**
 * Turn the user's event-server providers (Settings → "Groups' events") into
 * public event listings; mirrors `discoverGroups` in `../groups.ts`. Only
 * Mobilizon is implemented (see `gancio.ts`): a non-Mobilizon domain gets an
 * honest "not supported yet" rather than a silent empty list, so the user
 * knows why nothing shows up.
 */
export async function discoverProviderEvents(
	domains: readonly string[],
	page = 1
): Promise<ProviderEventsResult[]> {
	return Promise.all(
		domains.map(async (domain): Promise<ProviderEventsResult> => {
			let software: EventSoftware | null = null;
			try {
				software = (await isMobilizon(`https://${domain}`)) ? 'mobilizon' : null;
			} catch {
				software = null;
			}
			if (!software) {
				return {
					domain,
					events: [],
					error: 'Not a supported event server yet (only Mobilizon is implemented).',
					hasMore: false
				};
			}
			const result = await getEventProviderBackend(software).listPublicEvents(domain, page, EVENTS_PER_PROVIDER);
			return {
				domain,
				events: result.events,
				error: result.events.length === 0 && page === 1 ? 'No public events listed.' : null,
				hasMore: result.events.length === EVENTS_PER_PROVIDER
			};
		})
	);
}

/** A search answer from one provider, and how it was obtained. */
export interface ProviderEventSearch {
	domain: string;
	events: PublicEventSummary[];
	/** True when the provider has no search query and its listing was filtered. */
	filteredListing: boolean;
	error: string | null;
}

/** Search results are cached briefly: the same term typed twice costs nothing. */
const SEARCH_CACHE_TTL_MS = 60_000;
const searchCache = new Map<string, { at: number; events: PublicEventSummary[]; filteredListing: boolean }>();

function searchCacheKey(domain: string, term: string): string {
	return `${domain}:${term.trim().toLowerCase()}`;
}

/** Drop the cached event searches (logout / provider change). */
export function clearEventSearchCache(): void {
	searchCache.clear();
}

const SEARCH_EVENTS_LIMIT = 12;

/**
 * Search the user's event providers by term.
 *
 * A provider with a search query is searched through it. One without (Gancio)
 * has its public listing fetched once and filtered locally, and the result says
 * so, because a bounded directory filter is not a search and must not pretend
 * to be. An empty term asks the listing on every provider: a bare `!event`
 * browses recent events rather than searching for the word "". Bounded:
 * one request per provider (cached for a minute), never a paged crawl while the
 * user types.
 *
 * A provider that rejects (a GraphQL error, a refused request, a payload this
 * backend cannot read) rejects this call: the executor reports that kind as
 * failed instead of showing it as an empty result.
 *
 * `backendFor` is injectable so the choice can be tested without a network.
 */
export async function searchProviderEvents(
	domains: readonly string[],
	term: string,
	options: {
		limit?: number;
		/** 1-based page, for the results page's scoped paging. */
		page?: number;
		/** Cancels a superseded search at the gate. */
		signal?: AbortSignal;
		backendFor?: (software: EventSoftware) => EventProviderBackend;
		/** Which software a domain runs; injectable so the choice is testable. */
		softwareFor?: (domain: string) => Promise<EventSoftware | null>;
	} = {}
): Promise<ProviderEventSearch[]> {
	const limit = options.limit ?? SEARCH_EVENTS_LIMIT;
	const page = options.page ?? 1;
	const backendFor = options.backendFor ?? getEventProviderBackend;
	const softwareFor =
		options.softwareFor ??
		(async (domain: string): Promise<EventSoftware | null> => {
			try {
				return (await isMobilizon(`https://${domain}`)) ? 'mobilizon' : null;
			} catch {
				return null;
			}
		});

	return Promise.all(
		domains.map(async (domain): Promise<ProviderEventSearch> => {
			const key = `${searchCacheKey(domain, term)}:${page}`;
			const cached = searchCache.get(key);
			if (cached && Date.now() - cached.at <= SEARCH_CACHE_TTL_MS) {
				return {
					domain,
					events: cached.events.slice(0, limit),
					filteredListing: cached.filteredListing,
					error: null
				};
			}

			const software = await softwareFor(domain);
			if (!software) {
				return {
					domain,
					events: [],
					filteredListing: false,
					error: 'Not a supported event server yet (only Mobilizon is implemented).'
				};
			}

			const backend = backendFor(software);
			const needle = term.trim().toLowerCase();
			// An empty term is a BROWSE (a bare `!event`), not a search for "": the
			// provider's recent listing answers that, even on a provider that can
			// search.
			const searched = Boolean(backend.searchPublicEvents) && needle.length > 0;
			const answer =
				searched && backend.searchPublicEvents
					? await backend.searchPublicEvents(domain, term, page, limit, options.signal)
					: await backend.listPublicEvents(domain, page, limit, options.signal);
			// Only a keyword over a listing was filtered; browsing filtered nothing.
			const filteredListing = !searched && needle.length > 0;
			const events = filteredListing
				? answer.events.filter((event) => event.title.toLowerCase().includes(needle))
				: answer.events;

			searchCache.set(key, { at: Date.now(), events, filteredListing });
			return { domain, events, filteredListing, error: null };
		})
	);
}
