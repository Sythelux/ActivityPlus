/**
 * What THIS server can answer.
 *
 * Two halves:
 *
 * 1. A static profile per server variant: which query syntax it parses, which
 *    prefixes survive, and which result kinds it can return. Akkoma/Pleroma
 *    speak Postgres websearch syntax and search public posts only; GoToSocial
 *    understands `from:` and nothing else, over the user's own posts and
 *    replies to them; Pixelfed has accounts and hashtags and no status search.
 * 2. A runtime probe for status full-text search, because no API field reports
 *    it. The probe sends an operator-only status query: a rejection means the
 *    server parses operators (full-text on), a normal success means it does
 *    not. The answer is cached per server for a day.
 *
 * Detection never blocks the box: no token, an unauthorised answer or a
 * transport failure all leave the capability UNKNOWN, which offers everything
 * and lets the rail explain after the fact.
 */
import { extractStatus } from '$lib/api/rateLimit';
import { searchFediverse } from '$lib/api/search';
import type {
	KindCapability,
	PrefixName,
	SearchKind,
	SearchProfile,
	SearchSyntax
} from './types';
import { ALL_PREFIXES, SEARCH_KINDS } from './types';
import { I18nTags } from '$lib/i18n/tags';

export const FULL_TEXT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const FULL_TEXT_CACHE_KEY = 'searchFullText';

/** The result of one probe: on / off / still unknown. */
export type FullTextAnswer = boolean | null;

/** How one server's status search works, statically. */
type StatusSearchMode = 'full' | 'public' | 'own' | 'none';

interface VariantProfile {
	syntax: SearchSyntax;
	forwardedPrefixes: readonly PrefixName[];
	statusSearch: StatusSearchMode;
	/** Total words the server can search; Pixelfed cannot do statuses at all. */
	people: boolean;
	tags: boolean;
}

const VARIANTS: Record<string, VariantProfile> = {
	mastodon: { syntax: 'mastodon', forwardedPrefixes: ALL_PREFIXES, statusSearch: 'full', people: true, tags: true },
	friendica: { syntax: 'mastodon', forwardedPrefixes: ALL_PREFIXES, statusSearch: 'full', people: true, tags: true },
	firefish: { syntax: 'mastodon', forwardedPrefixes: ALL_PREFIXES, statusSearch: 'full', people: true, tags: true },
	pleroma: { syntax: 'websearch', forwardedPrefixes: [], statusSearch: 'public', people: true, tags: true },
	gotosocial: { syntax: 'from-only', forwardedPrefixes: ['from'], statusSearch: 'own', people: true, tags: true },
	pixelfed: { syntax: 'plain', forwardedPrefixes: [], statusSearch: 'none', people: true, tags: true }
};

/** Anything we do not recognise is treated as a Mastodon-shaped server. */
function variantFor(software: string): VariantProfile {
	return VARIANTS[software] ?? VARIANTS.mastodon!;
}

export interface ProfileInputs {
	/** Detected software (`detectSNS`: mastodon / pleroma / gotosocial / …). */
	software: string;
	/** Cached or probed full-text answer; `null` when unknown. */
	fullText: FullTextAnswer;
	/** Which providers the user configured (Settings → Services). */
	eventProviders: boolean;
	groupProviders: boolean;
	mapsProvider: boolean;
	/**
	 * Signed in on this server. The search endpoint needs a token, so a
	 * signed-out visitor is told that, per kind, instead of being sent a request
	 * that can only fail.
	 */
	loggedIn: boolean;
}

function kind(available: boolean, reasonTag?: string, noteTag?: string): KindCapability {
	return { available, ...(reasonTag ? { reasonTag } : {}), ...(noteTag ? { noteTag } : {}) };
}

/** Build the profile for one server variant and one set of provider settings. */
export function buildProfile(inputs: ProfileInputs): SearchProfile {
	const variant = variantFor(inputs.software);

	if (!inputs.loggedIn) {
		// Nothing can be searched without a token. Every kind carries the reason
		// (grey-not-hide), so no surface promises a result it cannot get, and the
		// executor asks no backend at all.
		const signedOut = {} as Record<SearchKind, KindCapability>;
		for (const name of SEARCH_KINDS) signedOut[name] = kind(false, I18nTags.search.reason_sign_in);
		return {
			software: inputs.software,
			fullText: inputs.fullText,
			syntax: variant.syntax,
			forwardedPrefixes: variant.forwardedPrefixes,
			kinds: signedOut
		};
	}

	let post: KindCapability;
	switch (variant.statusSearch) {
		case 'none':
			post = kind(false, I18nTags.search.reason_no_status_search);
			break;
		case 'own':
			// GoToSocial answers for the user's own posts and replies to them.
			post = kind(true, undefined, I18nTags.search.note_gts_own_posts);
			break;
		case 'public':
			post = kind(true, undefined, I18nTags.search.note_pleroma_public);
			break;
		default:
			post =
				inputs.fullText === false
					? kind(false, I18nTags.search.reason_no_full_text)
					: kind(true);
			break;
	}

	const kinds: Record<SearchKind, KindCapability> = {
		person: kind(variant.people),
		tag: kind(variant.tags),
		post,
		event: inputs.eventProviders
			? kind(true)
			: kind(false, I18nTags.search.reason_no_event_provider),
		place: inputs.mapsProvider ? kind(true) : kind(false, I18nTags.search.reason_no_maps_provider),
		group: inputs.groupProviders
			? kind(true)
			: kind(false, I18nTags.search.reason_no_group_providers)
	};

	return {
		software: inputs.software,
		fullText: inputs.fullText,
		syntax: variant.syntax,
		forwardedPrefixes: variant.forwardedPrefixes,
		kinds
	};
}

/** Per-server full-text cache: localStorage, one day, one boolean per server. */
export interface FullTextCache {
	read(server: string): FullTextAnswer;
	write(server: string, value: boolean): void;
}

interface CacheEntry {
	server: string;
	value: boolean;
	ts: number;
}

const memory = new Map<string, CacheEntry>();

function cacheKey(server: string): string {
	return server.replace(/\/+$/, '');
}

/** The default cache: localStorage, plus an in-memory copy for the session. */
export const fullTextCache: FullTextCache = {
	read(server: string): FullTextAnswer {
		const key = cacheKey(server);
		const hit = memory.get(key);
		if (hit) return Date.now() - hit.ts > FULL_TEXT_CACHE_TTL_MS ? null : hit.value;
		if (typeof localStorage === 'undefined') return null;
		try {
			const raw = localStorage.getItem(FULL_TEXT_CACHE_KEY);
			if (!raw) return null;
			const parsed = JSON.parse(raw) as CacheEntry;
			if (parsed.server !== key || Date.now() - parsed.ts > FULL_TEXT_CACHE_TTL_MS) return null;
			memory.set(key, parsed);
			return parsed.value;
		} catch {
			return null;
		}
	},
	write(server: string, value: boolean): void {
		const entry: CacheEntry = { server: cacheKey(server), value, ts: Date.now() };
		memory.set(entry.server, entry);
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(FULL_TEXT_CACHE_KEY, JSON.stringify(entry));
		} catch {
			// ignore quota
		}
	}
};

/** Drop the cached answer (logout / account switch / server change). */
export function clearFullTextCache(): void {
	memory.clear();
	if (typeof localStorage !== 'undefined') localStorage.removeItem(FULL_TEXT_CACHE_KEY);
}

/** The probe query: operator-only, which only a full-text server rejects. */
export const PROBE_QUERY = 'has:media';

export type ProbeTransport = (query: string) => Promise<unknown>;

/** The real transport: one silent status search at background priority. */
export const defaultProbeTransport: ProbeTransport = (query) =>
	searchFediverse(query, { type: 'statuses', limit: 1, silent: true });

/**
 * 401/403/404, a rate limit or a server fault say nothing about the operator
 * language: a 429 recorded as "full text is on" would be a lie cached for a
 * day, so anything that is not the server refusing the QUERY stays unknown.
 */
function isInconclusive(error: unknown): boolean {
	const status = extractStatus(error);
	if (status === null) {
		// No HTTP status at all: the request never completed (offline, CORS, abort).
		return true;
	}
	if (status === 401 || status === 403 || status === 404) return true;
	if (status === 408 || status === 429 || status >= 500) return true;
	return false;
}

/**
 * Probe once per server and cache the answer for a day.
 *
 * `loggedIn: false` skips the probe entirely: an anonymous probe would report
 * a rejection that says nothing about the server's search index.
 */
export async function detectFullText(
	server: string,
	options: {
		loggedIn?: boolean;
		cache?: FullTextCache;
		transport?: ProbeTransport;
	} = {}
): Promise<FullTextAnswer> {
	const cache = options.cache ?? fullTextCache;
	const cached = cache.read(server);
	if (cached !== null) return cached;
	if (options.loggedIn === false) return null;

	const transport = options.transport ?? defaultProbeTransport;
	try {
		await transport(PROBE_QUERY);
		// A normal success means the server ignored the operator as text.
		cache.write(server, false);
		return false;
	} catch (error) {
		if (isInconclusive(error)) return null;
		// It parsed the operator, which only full-text search does.
		cache.write(server, true);
		return true;
	}
}
