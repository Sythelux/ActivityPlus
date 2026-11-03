/**
 * The search executor.
 *
 * Takes what a query MEANS (the parser's `text` plus its `kinds`) and a set of
 * injected backends, dispatches each requested kind to the backend that
 * answers it, caps each kind and merges the hits into one ordered set.
 *
 * Injection is the whole point: the tests assert which backend was asked with
 * which arguments, that a kind this server cannot answer is never asked and is
 * reported as unsupported instead of as an empty result, and that a failing
 * backend costs its own kind only. No network, no Svelte.
 *
 * Request budget: one `fediverse` call answers people, posts and hashtags
 * together, so a plain three-kind search costs one request, not three. Sigils
 * narrow that call (`!person` asks for accounts only) but never reach the
 * server as text: the parser strips them before this runs.
 */
import type { Entity } from 'megalodon';
import type { PlaceSearchResult } from '$lib/api/places';
import type { PublicEventSummary } from '$lib/api/eventProviders';
import {
	FEDIVERSE_KINDS,
	SEARCH_KINDS,
	type FediverseKind,
	type GroupHit,
	type SearchKind,
	type SearchProfile,
	type SearchResult,
	type SearchResultSet,
	type KindStatus
} from './types';

/** What a parsed query asks for: the server-safe text and the kinds to hit. */
export interface SearchQueryInput {
	/** The query with sigils and local-only clauses removed. */
	text: string;
	/** Kinds to search; empty means every kind. */
	kinds: readonly SearchKind[];
}

/** The backends the executor may call. Implemented in `backends.ts`. */
export interface SearchBackends {
	/** Accounts, statuses and hashtags in one request (the server's own search). */
	fediverse(
		text: string,
		kinds: readonly FediverseKind[],
		limit: number
	): Promise<{
		accounts: Entity.Account[];
		statuses: Entity.Status[];
		hashtags: Entity.Tag[];
	}>;
	/** Event-provider search, or the provider's listing when it has no search. */
	events?(term: string, limit: number): Promise<PublicEventSummary[]>;
	/** Maps-provider place search. Submit only; the provider forbids typing load. */
	places?(term: string, limit: number): Promise<PlaceSearchResult[]>;
	/** Group directory filtering plus exact handle resolution. */
	groups?(term: string, limit: number): Promise<GroupHit[]>;
}

/**
 * Kinds the panel requests for one keystroke or one submission.
 *
 * While typing, only the home server's own search runs. The three kinds
 * that need a second provider each wait for an explicit submit:
 *
 * - places, because the maps provider forbids per-keystroke load,
 * - events, because that is one provider request per keystroke for a search
 *   the person has not finished typing,
 * - groups, because a full handle resolves through the home server and the
 *   remote instance, and a keyword filters every configured directory (unknown handles are resolved on Enter,
 *   never per keystroke).
 *
 * The rail says why each one waits instead of letting the pause read as a
 * stall, and Enter opens the results page, which runs all of them.
 */
export function panelKinds(kinds: readonly SearchKind[], submit: boolean): SearchKind[] {
	const base = requestedKinds(kinds);
	if (submit) return base;
	return base.filter((kind) => kind === 'person' || kind === 'post' || kind === 'tag');
}

/** Per-kind cap in the panel. The results page asks for its own, larger caps. */
export const PANEL_LIMITS: Record<SearchKind, number> = {
	person: 6,
	post: 6,
	tag: 4,
	event: 6,
	place: 6,
	group: 6
};

export interface ExecuteSearchOptions {
	/** What this server can answer; omitted means "assume every kind works". */
	profile?: SearchProfile;
	limits?: Partial<Record<SearchKind, number>>;
}

function isRateLimited(error: unknown): boolean {
	return error instanceof Error && error.name === 'RateLimitedError';
}

/**
 * A superseded run was cancelled on purpose. Its rejection is not
 * a fact about the server, so it must not become an `error` status: the caller
 * already has a newer query to show.
 */
function isAborted(error: unknown): boolean {
	return error instanceof Error && error.name === 'AbortError';
}

/** Requested kinds, de-duplicated and in canonical order; empty input means all. */
export function requestedKinds(kinds: readonly SearchKind[]): SearchKind[] {
	const wanted = new Set(kinds.length > 0 ? kinds : SEARCH_KINDS);
	return SEARCH_KINDS.filter((kind) => wanted.has(kind));
}

/** True when the kind may be asked at all on this server. */
function kindAvailable(kind: SearchKind, profile?: SearchProfile): boolean {
	if (!profile) return true;
	return profile.kinds[kind]?.available !== false;
}

/**
 * Run one query. Never rejects: a backend failure becomes that kind's status,
 * so the other kinds keep their results.
 */
export async function executeSearch(
	input: SearchQueryInput,
	backends: SearchBackends,
	options: ExecuteSearchOptions = {}
): Promise<SearchResultSet> {
	const status = {} as Record<SearchKind, KindStatus>;
	for (const kind of SEARCH_KINDS) status[kind] = 'ok';

	const wanted = requestedKinds(input.kinds).filter((kind) => {
		if (kindAvailable(kind, options.profile)) return true;
		status[kind] = 'unsupported';
		return false;
	});
	const asked = new Set<SearchKind>(wanted);
	const limitOf = (kind: SearchKind) => options.limits?.[kind] ?? PANEL_LIMITS[kind];
	const text = input.text.trim();

	/** Per-kind hits, still unsliced, so `truncated` can be told from the raw count. */
	const raw = new Map<SearchKind, SearchResult[]>();
	/**
	 * Per-kind: how many hits the backend was ASKED for. "More available" is
	 * measured against this, never against the display cap: a kind capped at 4
	 * but requested with 6 (the unscoped three-kind call) answering 4 is
	 * complete, and reading it as truncated was the hashtag false positive.
	 */
	const requested = new Map<SearchKind, number>();

	const fediverseKinds = FEDIVERSE_KINDS.filter((kind) => asked.has(kind));
	const tasks: Array<Promise<void>> = [];

	if (fediverseKinds.length > 0 && text) {
		const limit = Math.max(...fediverseKinds.map(limitOf));
		for (const kind of fediverseKinds) requested.set(kind, limit);
		tasks.push(
			backends
				.fediverse(text, fediverseKinds, limit)
				.then((page) => {
					if (fediverseKinds.includes('person')) {
						raw.set(
							'person',
							page.accounts.map((account) => ({ kind: 'person', account }) satisfies SearchResult)
						);
					}
					if (fediverseKinds.includes('post')) {
						raw.set(
							'post',
							page.statuses.map((status2) => ({ kind: 'post', status: status2 }) satisfies SearchResult)
						);
					}
					if (fediverseKinds.includes('tag')) {
						raw.set(
							'tag',
							page.hashtags.map((tag) => ({ kind: 'tag', tag }) satisfies SearchResult)
						);
					}
				})
				.catch((error: unknown) => {
					if (isAborted(error)) return;
					for (const kind of fediverseKinds) {
						status[kind] = isRateLimited(error) ? 'rate-limited' : 'error';
					}
				})
		);
	}

	// A kind with no backend is unsupported by THIS build (the sigil's ticket
	// has not landed), which is a fact about the app, not a failed request.
	const eventBackend = backends.events;
	// Events can be browsed: a bare `!event` asks for the provider's recent
	// listing rather than for the word "event".
	if (asked.has('event')) {
		if (!eventBackend) status.event = 'unsupported';
		else {
			requested.set('event', limitOf('event'));
			tasks.push(
				eventBackend(text, limitOf('event'))
					.then((events) => {
						raw.set(
							'event',
							events.map((event) => ({ kind: 'event', event }) satisfies SearchResult)
						);
					})
					.catch((error: unknown) => {
						if (isAborted(error)) return;
						status.event = isRateLimited(error) ? 'rate-limited' : 'error';
					})
			);
		}
	}

	const placeBackend = backends.places;
	if (asked.has('place') && text) {
		if (!placeBackend) status.place = 'unsupported';
		else {
			requested.set('place', limitOf('place'));
			tasks.push(
				placeBackend(text, limitOf('place'))
					.then((places) => {
						raw.set(
							'place',
							places.map((place) => ({ kind: 'place', place }) satisfies SearchResult)
						);
					})
					.catch((error: unknown) => {
						if (isAborted(error)) return;
						status.place = isRateLimited(error) ? 'rate-limited' : 'error';
					})
			);
		}
	}

	const groupBackend = backends.groups;
	if (asked.has('group')) {
		if (!groupBackend) status.group = 'unsupported';
		else {
			requested.set('group', limitOf('group'));
			tasks.push(
				groupBackend(text, limitOf('group'))
					.then((groups) => {
						raw.set(
							'group',
							groups.map(
								(hit) =>
									({ kind: 'group', group: hit.group, account: hit.account }) satisfies SearchResult
							)
						);
					})
					.catch((error: unknown) => {
						if (isAborted(error)) return;
						status.group = isRateLimited(error) ? 'rate-limited' : 'error';
					})
			);
		}
	}

	await Promise.allSettled(tasks);

	const truncated: SearchKind[] = [];
	const results: SearchResult[] = [];
	for (const kind of SEARCH_KINDS) {
		if (status[kind] !== 'ok') continue;
		const hits = raw.get(kind);
		if (!hits || hits.length === 0) continue;
		const cap = limitOf(kind);
		// Measured against what the backend was ASKED for, never against the cap:
		// the panel asks 6 for three kinds and shows at most 4 hashtags, so 4
		// hashtags back is a complete answer, not a truncation.
		//
		// A quiet answer is the only proof there is nothing more. A SATURATED one
		// (the backend returned everything it was asked for) is not a guarantee,
		// but it is the only signal the protocol gives, and it is what lets the
		// results page offer Next: comparing against `hits > cap` instead would
		// never fire for a kind whose cap equals the request, which is every kind
		// on the page (24 asked, 24 shown) and people/posts in the panel (6/6).
		if (hits.length >= (requested.get(kind) ?? cap)) {
			truncated.push(kind);
		}
		results.push(...hits.slice(0, cap));
	}

	return { results, status, truncated };
}

/** Group an ordered hit list by kind, for a panel with one heading per kind. */
export function groupByKind(results: readonly SearchResult[]): Array<{
	kind: SearchKind;
	results: SearchResult[];
}> {
	return SEARCH_KINDS.map((kind) => ({
		kind,
		results: results.filter((result) => result.kind === kind)
	})).filter((group) => group.results.length > 0);
}
