/**
 * Groups facade.
 *
 * megalodon has NO groups API (verified against v10.3.0: see the research
 * comment on issue #2). A group is an ActivityPub actor of type `Group`, so
 * the whole feature is built on the Account + Follow primitives plus one tiny
 * raw fetch (WebFinger). Groups work on ANY server: there is no
 * `/api/v1/groups` nav gate (that endpoint 404s on Mastodon/Akkoma). The
 * enablement signal is successful Group actor resolution, fail-closed:
 *
 * - resolve:     searchAccount(acct, { resolve: true }) via the home server
 *                (same-origin, no CORS); `account.group` is a hint, not a
 *                gate (many servers leave it null). Falls back to a raw
 *                RFC 7033 WebFinger lookup, first on the home server and then
 *                on the target domain itself (the authoritative source for
 *                remote groups), which must end at an actor whose `type` is
 *                `Group`.
 * - timeline:    getAccountStatuses(groupId): the actor's outbox IS the
 *                group history.
 * - join/leave:  followAccount / unfollowAccount (most group servers accept
 *                follows automatically; locked groups answer with `requested`).
 * - membership:  getRelationship(groupId).following.
 * - members:     getAccountFollowers(groupId) + followers_count.
 * - post:        postStatus mentioning @group@domain in a public post; the
 *                group then boosts it to its members.
 * - discover:    `discoverGroups()` turns the user's group providers
 *                (Settings) into suggestions: see below.
 */
import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import {
	createClient,
	getAccountByAcct,
	getAccountStatuses,
	getRelationship,
	followAccount,
	unfollowAccount,
	postStatus
} from './index';
import { gateFetch } from './http';
import { noteDiscoveryError } from './rateLimit';
import { matchesQuery, normalizeForSearch, searchHaystack } from '$lib/search/liveFilter';
import { sanitizeHtml } from '$lib/sanitize';
import { renderMarkdown, resolveHref } from '$lib/markdown';

export interface ParsedAcct {
	name: string;
	/** null when the handle has no domain part (local account). */
	domain: string | null;
}

/** Split a fediverse handle into name and optional domain (`@` prefix ok). */
export function parseAcct(acct: string): ParsedAcct {
	const normalized = acct.trim().replace(/^@/, '');
	const at = normalized.indexOf('@');
	if (at === -1) return { name: normalized, domain: null };
	return { name: normalized.slice(0, at), domain: normalized.slice(at + 1) };
}

/**
 * One canonical spelling of a handle, for comparing two accounts that may have
 * come from different places: `gameDev@Pawb.Social`, `@gamedev@pawb.social` and
 * `gamedev@ pawb.social` are the same account.
 *
 * A domain-less handle (how Mastodon reports a LOCAL account) is qualified with
 * `homeHost`, because the WebFinger path in `actorToAccount` always builds a
 * fully-qualified `name@domain`: a local group resolved through the app and the
 * same group read back off the follow list are otherwise two different keys.
 *
 * `''` when there is no usable name: an unusable key must never be equal to
 * another unusable key, or two junk accounts would "match" each other.
 */
export function groupAcctKey(acct: string | null | undefined, homeHost: string | null): string {
	const { name, domain } = parseAcct(acct ?? '');
	if (!name) return '';
	return `${name.toLowerCase()}@${(domain ?? homeHost ?? '').toLowerCase()}`;
}

/**
 * Resolve a group by handle. Primary path is the home server's account
 * search (the existing `getAccountByAcct`); when that misses, fall back to a
 * raw RFC 7033 WebFinger lookup on the home server domain for a Group actor.
 * `signal` cancels a superseded search (issue #78).
 */
export async function resolveGroupAcct(acct: string, signal?: AbortSignal): Promise<Entity.Account> {
	try {
		return await getAccountByAcct(acct);
	} catch (primaryErr) {
		try {
			return await resolveGroupViaWebFinger(acct, signal);
		} catch {
			throw primaryErr;
		}
	}
}

interface WebFingerLink {
	rel?: string;
	type?: string;
	href?: string;
}

interface WebFingerJrd {
	subject?: string;
	links?: WebFingerLink[];
}

/**
 * Pick the RFC 7033 `rel="self"` link pointing at an ActivityPub actor
 * (`application/activity+json` / ActivityStreams LD+JSON profile).
 */
export function selectWebFingerSelfLink(links: WebFingerLink[] | undefined): WebFingerLink | null {
	if (!links || !Array.isArray(links)) return null;
	return (
		links.find(
			(l) =>
				l &&
				l.rel === 'self' &&
				typeof l.href === 'string' &&
				(!l.type || /activity\+json|activitystreams/i.test(l.type))
		) ?? null
	);
}

/** A fetch that reached the server but got a non-2xx back; `status` lets `noteDiscoveryError` classify it. */
class HttpStatusError extends Error {
	status: number;
	constructor(status: number) {
		super(`Request failed with status ${status}.`);
		this.status = status;
	}
}

async function fetchJson(url: string, accept: string, signal?: AbortSignal): Promise<unknown> {
	const res = await gateFetch(url, { priority: 'background', headers: { Accept: accept }, signal });
	if (!res.ok) throw new HttpStatusError(res.status);
	return res.json();
}

/**
 * Fetch and parse a WebFinger JRD for `resource` from one base URL. `error` is
 * the raw failure (for the caller to classify, see `resolveGroupViaWebFinger`
 * feeding the home-server attempt into the discovery circuit breaker);
 * `jrd: null` either way lets the caller try the next candidate host instead
 * of aborting on the first miss.
 */
async function fetchWebFinger(
	base: string,
	resource: string,
	signal?: AbortSignal
): Promise<{ jrd: WebFingerJrd | null; error?: unknown }> {
	const url = `${base}/.well-known/webfinger?resource=${encodeURIComponent(resource)}`;
	try {
		return { jrd: (await fetchJson(url, 'application/jrd+json', signal)) as WebFingerJrd };
	} catch (error) {
		return { jrd: null, error };
	}
}

/**
 * RFC 7033 WebFinger fallback: resolve `acct:name@domain`, follow the
 * `rel="self"` ActivityPub link, and require the actor to be a Group.
 *
 * Two candidate hosts are tried, in order:
 * 1. **The home server** (`mastodonServerUri`): same-origin, no CORS, and it
 *    answers for accounts it already knows. This is *not enough* for remote
 *    groups: Mastodon does not proxy WebFinger for them. Verified live:
 *    `mastodon.social/.well-known/webfinger?resource=acct:x@lemmy.world`
 *    returns **404**.
 * 2. **The target domain itself**: the authoritative source. The same query
 *    on the community's own host (e.g. `lemmy.world`) returns **200** with
 *    `rel="self"` → `application/activity+json`. This is the path that
 *    actually resolves remote Group actors; the previous code only ever
 *    queried the home server, which is why remote handle searches 404'd.
 */
export async function resolveGroupViaWebFinger(
	acct: string,
	signal?: AbortSignal
): Promise<Entity.Account> {
	const { mastodonServerUri } = get(auth);
	if (!mastodonServerUri) {
		throw new Error('No server configured. Sign in to continue.');
	}

	const { name, domain } = parseAcct(acct);
	const homeHost = new URL(mastodonServerUri).host;
	const targetDomain = domain ?? homeHost;
	const homeBase = mastodonServerUri.replace(/\/+$/, '');
	const resource = `acct:${name}@${targetDomain}`;

	const candidates =
		targetDomain === homeHost ? [homeBase] : [homeBase, `https://${targetDomain}`];

	let self: WebFingerLink | null = null;
	for (const base of candidates) {
		const attempt = await fetchWebFinger(base, resource, signal);
		// Only the HOME server's own health belongs on the discovery breaker: a
		// 404 there is the documented, expected "does not proxy remote WebFinger"
		// case (see point 1 above) and `noteDiscoveryError` already discounts
		// plain 4xx; a 5xx/network failure is a real signal the home server's
		// relay is unwell, same as Explore's. A failure resolving the TARGET
		// domain is about that one remote account, not discovery-wide, and must
		// not trip a breaker that would then block every other candidate too.
		// No explicit server arg: `noteDiscoveryError` defaults to the active
		// `mastodonServerUri`, the exact key `isDiscoveryPaused()` reads
		// elsewhere; the bare host here is not that key.
		if (base === homeBase && attempt.error) noteDiscoveryError(attempt.error);
		self = selectWebFingerSelfLink(attempt.jrd?.links);
		if (self?.href) break;
	}
	if (!self?.href) {
		throw new Error(`@${acct} has no resolvable ActivityPub profile.`);
	}

	let actor: Record<string, unknown>;
	try {
		actor = (await fetchJson(
			self.href,
			'application/activity+json',
			signal
		)) as Record<string, unknown>;
	} catch {
		throw new Error(`@${acct} was not found.`);
	}

	// Fail closed: the actor MUST declare `type: "Group"`. A missing type is a
	// rejection, not an acceptance (the module contract is Group-only).
	if (typeof actor.type !== 'string' || actor.type.toLowerCase() !== 'group') {
		throw new NotAGroupError(acct);
	}

	return actorToAccount(actor, name, targetDomain);
}

/**
 * Thrown only when a handle's actor document was actually fetched and
 * declares a non-Group `type`, the one conclusive "no" `resolveGroupViaWebFinger`
 * can give. Every other failure (home server WebFinger down, target domain
 * unreachable, actor fetch 401/503/network error) means "could not tell this
 * time", not "not a group": `probeGroupCandidates` relies on this distinction
 * so a flaky relay or an authorized-fetch-only server does not get a handle
 * permanently blacklisted from Re-check.
 */
export class NotAGroupError extends Error {
	constructor(acct: string) {
		super(`@${acct} is not a group actor.`);
		this.name = 'NotAGroupError';
	}
}

/**
 * Map an ActivityPub actor document to the subset of `Entity.Account` the
 * groups UI needs (avatar, name, handle, counts). Follower/status
 * counts are unknown from a bare actor document: they read as 0.
 */
export function actorToAccount(
	actor: Record<string, unknown>,
	name: string,
	domain: string
): Entity.Account {
	const icon = Array.isArray(actor.icon) ? actor.icon[0] : actor.icon;
	const avatar =
		icon && typeof icon === 'object' && typeof (icon as { url?: unknown }).url === 'string'
			? (icon as { url: string }).url
			: '';
	const username =
		typeof actor.preferredUsername === 'string' ? actor.preferredUsername : name;
	const displayName = typeof actor.name === 'string' ? actor.name : username;
	const id = typeof actor.id === 'string' ? actor.id : '';
	return {
		id,
		username,
		acct: `${username}@${domain}`,
		display_name: displayName,
		locked: false,
		group: true,
		noindex: false,
		suspended: null,
		limited: null,
		created_at: typeof actor.published === 'string' ? actor.published : '',
		followers_count: 0,
		following_count: 0,
		statuses_count: 0,
		note: '',
		url: typeof actor.url === 'string' ? actor.url : id,
		avatar,
		avatar_static: avatar,
		header: '',
		header_static: '',
		emojis: [],
		moved: null,
		fields: [],
		bot: null
	};
}

// --- Group operations (all existing megalodon surface) ---

/** The group's timeline: the group actor's own statuses (its outbox). */
export function getGroupTimeline(accountId: string): Promise<Entity.Status[]> {
	return getAccountStatuses(accountId);
}

/** Join a group, following the Group actor. */
export function joinGroup(accountId: string): Promise<Entity.Relationship> {
	return followAccount(accountId);
}

/** Leave a group, unfollowing the Group actor. */
export function leaveGroup(accountId: string): Promise<Entity.Relationship> {
	return unfollowAccount(accountId);
}

/** Membership status: the signed-in user is a member when `following`. */
export function getMembership(accountId: string): Promise<Entity.Relationship> {
	return getRelationship(accountId);
}

/** Fetch some member accounts of a group (the group's followers). */
export async function getGroupMembers(accountId: string): Promise<Entity.Account[]> {
	const client = createClient();
	const res = await client.getAccountFollowers(accountId, { limit: 40 });
	return res.data;
}

/**
 * Post to a group by mentioning `@group@domain` in a public post. The
 * mention is prepended when the draft does not already contain it.
 */
export async function postToGroup(
	account: Entity.Account,
	status: string,
	visibility: Entity.StatusVisibility = 'public'
): Promise<Entity.Status> {
	const mention = `@${account.acct.replace(/^@/, '')}`;
	const text = status.includes(mention) ? status : `${mention} ${status}`;
	return postStatus({ status: text, visibility });
}

// --- Discovery from group providers (Settings → Groups) ---

/**
 * A group to suggest. Listing data (cover, counts) is free and shown at once;
 * the full account is resolved through the home server lazily when the tile
 * becomes visible. Optional fields are omitted when the provider listing does
 * not carry them: the UI shows a neutral cover / omits the count rather than
 * inventing a value.
 */
export interface GroupSuggestion {
	acct: string;
	name: string;
	avatar: string;
	/** Cover image (the group actor's `header` / Lemmy `banner`). */
	header?: string;
	/** Members/subscribers, when the listing provides a trustworthy number. */
	followers_count?: number;
	/** Posts, when the listing provides a trustworthy number. */
	statuses_count?: number;
}

export interface ProviderResult {
	provider: string;
	suggestions: GroupSuggestion[];
	/** Set when the provider could not be reached or listed no groups. */
	error: string | null;
	/**
	 * Whether a further `discoverGroups(providers, page + 1, …)` call could
	 * still return more from this provider: a full page, by page size. A
	 * short (or empty) page is the end of this provider's list.
	 */
	hasMore: boolean;
	/**
	 * Which listing API answered for this domain, once known (`null` for a
	 * plain handle provider, or a domain nothing could be listed from). Pass
	 * back via `knownKinds` on the next page so a domain already identified as
	 * Lemmy is not re-probed as a Mastodon directory on every page; mixing
	 * sources mid-pagination would also produce a nonsensical, possibly
	 * duplicated list.
	 */
	kind: ProviderKind | null;
}

export type ProviderKind = 'mastodon' | 'lemmy';

/** How many suggestions to take from one provider, per page. */
const SUGGESTIONS_PER_PROVIDER = 12;

/** A provider entry is either a single group handle or a server domain. */
export function parseProvider(entry: string): { kind: 'handle'; acct: string } | { kind: 'domain'; domain: string } | null {
	const value = entry.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
	if (!value) return null;
	const { name, domain } = parseAcct(value);
	if (domain) return { kind: 'handle', acct: `${name}@${domain}` };
	return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(name) ? { kind: 'domain', domain: name.toLowerCase() } : null;
}

interface DirectoryAccount {
	username?: string;
	display_name?: string;
	avatar?: string;
	header?: string;
	group?: boolean | null;
	followers_count?: number;
	statuses_count?: number;
}

interface LemmyCommunityView {
	community?: {
		name?: string;
		title?: string;
		icon?: string | null;
		banner?: string | null;
	};
	counts?: { subscribers?: number; posts?: number };
}

interface ProviderPage {
	suggestions: GroupSuggestion[];
	kind: ProviderKind | null;
}

/** One page of the Mastodon-compatible profile directory, or `null` on any failure. */
async function fetchDirectoryPage(
	domain: string,
	page: number,
	limit: number
): Promise<GroupSuggestion[] | null> {
	try {
		const offset = (page - 1) * limit;
		const dir = (await fetchJson(
			`https://${domain}/api/v1/directory?local=true&order=active&limit=${limit}&offset=${offset}`,
			'application/json'
		)) as DirectoryAccount[];
		const groups = Array.isArray(dir) ? dir.filter((a) => a.group && a.username) : [];
		return groups.map((a) => ({
			acct: `${a.username}@${domain}`,
			name: a.display_name || a.username!,
			avatar: a.avatar ?? '',
			header: a.header ?? '',
			followers_count: a.followers_count,
			statuses_count: a.statuses_count
		}));
	} catch {
		return null;
	}
}

/** One page of Lemmy's community list. */
async function fetchLemmyPage(domain: string, page: number, limit: number): Promise<GroupSuggestion[]> {
	const lemmy = (await fetchJson(
		`https://${domain}/api/v3/community/list?type_=Local&sort=Active&limit=${limit}&page=${page}`,
		'application/json'
	)) as { communities?: LemmyCommunityView[] };
	return (lemmy.communities ?? [])
		.filter((view): view is LemmyCommunityView & { community: NonNullable<LemmyCommunityView['community']> } =>
			Boolean(view.community?.name)
		)
		.map((view) => {
			const community = view.community;
			return {
				acct: `${community.name}@${domain}`,
				name: community.title || community.name!,
				avatar: community.icon ?? '',
				header: community.banner ?? '',
				followers_count: view.counts?.subscribers,
				statuses_count: view.counts?.posts
			};
		});
}

/**
 * One page of groups hosted on a server. `knownKind`, once a page has
 * answered, pins which listing API this domain actually is; without it,
 * every page would re-run the "try Mastodon, fall back to Lemmy" probe below,
 * which is wasteful AND unsafe mid-pagination: an ambiguous domain could
 * answer from a different API on page 2 than it did on page 1, producing a
 * garbled, possibly-duplicated list. Only page 1, with no known kind yet, is
 * allowed to make that call. A NON-empty page 1 result is what settles it:
 * an empty page 1 directory response is not proof the domain isn't
 * Mastodon-compatible (a server with zero local groups looks identical to a
 * server with no directory at all), so Lemmy is still tried as the fallback
 * exactly as before.
 */
async function listProviderGroups(
	domain: string,
	page: number,
	knownKind?: ProviderKind
): Promise<ProviderPage> {
	if (knownKind !== 'lemmy') {
		const directoryPage = await fetchDirectoryPage(domain, page, SUGGESTIONS_PER_PROVIDER);
		if (directoryPage !== null && (knownKind === 'mastodon' || directoryPage.length > 0)) {
			return { suggestions: directoryPage, kind: 'mastodon' };
		}
	}
	try {
		const lemmyPage = await fetchLemmyPage(domain, page, SUGGESTIONS_PER_PROVIDER);
		return {
			suggestions: lemmyPage,
			kind: lemmyPage.length > 0 || knownKind === 'lemmy' ? 'lemmy' : null
		};
	} catch {
		return { suggestions: [], kind: null };
	}
}

/**
 * Turn the user's group providers into suggestions. Handles become one
 * suggestion each without a request; domains are listed via the provider's
 * public API. A provider that fails never blocks the others.
 */
export async function discoverGroups(
	providers: readonly string[],
	page = 1,
	knownKinds: ReadonlyMap<string, ProviderKind> = new Map()
): Promise<ProviderResult[]> {
	return Promise.all(
		providers.map(async (entry): Promise<ProviderResult> => {
			const parsed = parseProvider(entry);
			if (!parsed) {
				return {
					provider: entry,
					suggestions: [],
					error: 'Not a group handle or server domain.',
					hasMore: false,
					kind: null
				};
			}
			if (parsed.kind === 'handle') {
				// A single handle is one suggestion, never a second page of it.
				return {
					provider: entry,
					suggestions:
						page === 1 ? [{ acct: parsed.acct, name: parseAcct(parsed.acct).name, avatar: '' }] : [],
					error: null,
					hasMore: false,
					kind: null
				};
			}
			try {
				const { suggestions, kind } = await listProviderGroups(
					parsed.domain,
					page,
					knownKinds.get(parsed.domain)
				);
				return {
					provider: parsed.domain,
					suggestions,
					error: suggestions.length || page > 1 ? null : 'No public groups listed.',
					// A full page might have a next one; a short (or empty) page is
					// this provider's end, by page size.
					hasMore: suggestions.length === SUGGESTIONS_PER_PROVIDER,
					kind
				};
			} catch {
				return { provider: parsed.domain, suggestions: [], error: 'Could not be reached.', hasMore: false, kind: null };
			}
		})
	);
}

/**
 * Dedupe merged provider suggestions by `acct` (first wins). Two Settings
 * providers can resolve to the same group (e.g. a handle entry and a domain
 * listing); surfaces that `flatMap` results into ONE keyed `{#each}` must
 * filter first or Svelte throws `each_key_duplicate`. Per-provider rendering
 * (/groups) keys separately and does not need this.
 */
export function uniqueSuggestions(suggestions: readonly GroupSuggestion[]): GroupSuggestion[] {
	const seen = new Set<string>();
	return suggestions.filter((s) => {
		if (seen.has(s.acct)) return false;
		seen.add(s.acct);
		return true;
	});
}

// --- Local filtering ("My groups" + the provider grid, issue #61) ---

/**
 * Normalise a filter box value once: trimmed and search-folded (lowercased,
 * accents stripped) through the shared helper. Direct callers can pass the raw
 * box value to `matchesGroupFilter` too: normalising is idempotent.
 */
export function groupFilterTerm(raw: string): string {
	return normalizeForSearch(raw).trim();
}

/**
 * Case- and accent-insensitive match on a group's display name and/or handle
 * (`acct`). Shared by the Suggested grid and "My groups" so both filter
 * identically rather than keeping a private copy of the same ten lines.
 *
 * Issue #69 moved the rule set into `$lib/search/liveFilter` so Settings uses
 * the exact same one: every whitespace-separated query token must prefix-match
 * a word in the haystack (`@`/`.` split handles into words). This is stricter
 * than the old `includes()` rule: a mid-word substring no longer matches,
 * which is the documented one-rule-set behaviour. An empty term matches
 * everything.
 */
export function matchesGroupFilter(group: { name: string; acct: string }, term: string): boolean {
	const needle = groupFilterTerm(term);
	if (!needle) return true;
	return matchesQuery(searchHaystack(group.name, group.acct), needle);
}

/**
 * Map a followed `Entity.Account` to the tile shape. "My groups" already holds
 * resolved accounts, so the tile never needs its lazy resolve.
 */
export function accountToGroupSuggestion(account: Entity.Account): GroupSuggestion {
	return {
		acct: account.acct,
		name: account.display_name || account.username,
		avatar: account.avatar,
		header: account.header,
		followers_count: account.followers_count,
		statuses_count: account.statuses_count
	};
}

/**
 * What "My groups" shows right now. The store starts empty and is only filled
 * client-side, so an empty list is "still loading" until a fetch has settled,
 * and only `empty` once it has. Derived as a pure function so the honest
 * empty state is testable without a component.
 */
export type MyGroupsState = 'loading' | 'empty' | 'no-matches' | 'list';

export interface MyGroupsStateInput {
	/** A follow-list fetch is in flight. */
	loading: boolean;
	/** Groups held before filtering. */
	total: number;
	/** Groups left after filtering. */
	visible: number;
	/** The normalised filter term (see `groupFilterTerm`). */
	term: string;
}

export function deriveMyGroupsState({
	loading,
	total,
	visible,
	term
}: MyGroupsStateInput): MyGroupsState {
	// Only a *cold* store is "loading", groups already painted stay on screen
	// while a background revalidate runs.
	if (loading && total === 0) return 'loading';
	if (total === 0) return 'empty';
	// A filter that removed everything is not the same as having no groups.
	if (term.length > 0 && visible === 0) return 'no-matches';
	return 'list';
}

// --- Per-server grouping + the /groups tab set (issue #61, slice 3) ---
//
// A Pleroma instance hosts many groups at `/c/<name>`, so the tab granularity
// is the **domain**, not the individual group. Following `@gamedev@pawb.social`
// yields a `[ pawb.social ]` tab; `gamedev` is listed inside My groups.

/** The home server's host, or `null`. `new URL` throws on junk, fail closed. */
export function homeServerHost(uri: string | null | undefined): string | null {
	if (!uri) return null;
	try {
		return new URL(uri).host;
	} catch {
		return null;
	}
}

/**
 * The host an account is hosted on. A local account's `acct` carries no
 * `@domain`, so the home server is the fallback: the same idiom
 * `resolveGroupViaWebFinger` uses. `''` when neither is known, which callers
 * treat as "no server to file this under".
 */
export function groupServerDomain(acct: string, homeHost: string | null): string {
	return parseAcct(acct).domain ?? homeHost ?? '';
}

export interface GroupServerBucket {
	/** Host the groups are hosted on. */
	domain: string;
	accounts: Entity.Account[];
}

/**
 * Bucket followed groups by host. Most-groups-first so the server you actually
 * use takes the first slot under the tab cap, then domain ascending as a
 * locale-independent tie-break (a `localeCompare` order would shift with the
 * user's language and make the tab set unstable).
 */
export function groupServersOf(
	accounts: readonly Entity.Account[],
	homeHost: string | null
): GroupServerBucket[] {
	const byDomain = new Map<string, Entity.Account[]>();
	for (const account of accounts) {
		const domain = groupServerDomain(account.acct ?? '', homeHost);
		if (!domain) continue;
		const bucket = byDomain.get(domain);
		if (bucket) bucket.push(account);
		else byDomain.set(domain, [account]);
	}
	return [...byDomain.entries()]
		.map(([domain, bucketAccounts]) => ({ domain, accounts: bucketAccounts }))
		.sort((a, b) => {
			if (b.accounts.length !== a.accounts.length) return b.accounts.length - a.accounts.length;
			const left = a.domain.toLowerCase();
			const right = b.domain.toLowerCase();
			if (left === right) return 0;
			return left < right ? -1 : 1;
		});
}

/** The followed group actors hosted on `domain`, in follow-list order. */
export function groupsOnServer(
	accounts: readonly Entity.Account[],
	domain: string,
	homeHost: string | null
): Entity.Account[] {
	const wanted = domain.trim().toLowerCase();
	if (!wanted) return [];
	return accounts.filter(
		(account) =>
			groupServerDomain(account.acct ?? '', homeHost).toLowerCase() === wanted
	);
}

export interface GroupServerTabPlan {
	/** Domains that get a tab, in order. */
	shown: string[];
	/** Domains that fell past the cap, what the `More` overflow covers. */
	overflow: string[];
	/** Whether `More` is worth rendering at all. */
	overflowed: boolean;
}

/**
 * Cap the per-server tabs and say what overflowed. `More` exists only when the
 * cap actually bit, so the common single-server case reads
 * `My groups · Suggested · pawb.social` with no dead tab.
 */
export function planGroupServerTabs(
	buckets: readonly GroupServerBucket[],
	cap: number
): GroupServerTabPlan {
	const shown: string[] = [];
	const overflow: string[] = [];
	buckets.forEach((bucket, index) => {
		(index < cap ? shown : overflow).push(bucket.domain);
	});
	return { shown, overflow, overflowed: overflow.length > 0 };
}

// --- Tier 3: the manual "Re-check" escape hatch (issue #61) ---
//
// The only way to find a Group actor the home server does not flag is to ask
// the group's own server. That is one cross-origin request per candidate
// account, so it is **manual only**: a blanket sweep on page load would be
// 1-2 requests per followed account against third-party domains, every load.

/** Hard cap on probes per manual re-check. Each probe is a cross-origin request. */
export const RECHECK_PROBE_CAP = 20;

export interface RecheckCandidates {
	/** Handles worth a WebFinger probe, in follow-list order. */
	accts: string[];
	/** Candidates left unprobed because the cap cut the run short. */
	remaining: number;
}

/**
 * The followed accounts worth probing: everything the follow list returns that
 * the store does not already hold. A group already in the store is already a
 * confirmed Group, so probing it would be a wasted request. `rejected` is the
 * durable record of handles a PAST run already probed and got a "no" from
 * (`$lib/stores/groups.ts`'s `getRejectedCandidates`); without it, the cap
 * fills from the front of the follow list on every single run, so a follow
 * list with more than `cap` non-group accounts near the front means Re-check
 * can click forever and never reach anything past them.
 */
export function recheckCandidates(
	followed: readonly Entity.Account[],
	known: readonly Entity.Account[],
	cap: number = RECHECK_PROBE_CAP,
	rejected: ReadonlySet<string> = new Set()
): RecheckCandidates {
	const knownIds = new Set(known.map((account) => account.id));
	const accts: string[] = [];
	let remaining = 0;
	for (const account of followed) {
		if (!account?.id || knownIds.has(account.id)) continue;
		const acct = (account.acct ?? '').trim();
		if (!acct || rejected.has(acct)) continue;
		if (accts.length >= cap) {
			remaining += 1;
			continue;
		}
		accts.push(acct);
	}
	return { accts, remaining };
}

export interface RecheckResult {
	/** Accounts that answered and declared themselves a `Group`. */
	found: Entity.Account[];
	/**
	 * Handles whose actor document was actually fetched and is conclusively
	 * NOT a Group: safe to remember and skip on every future Re-check
	 * (`rememberRejectedCandidates`).
	 */
	confirmedNotGroup: string[];
	/**
	 * Count of handles that failed for any other reason (WebFinger down,
	 * unreachable, 401/503, aborted): "could not tell this time", not a
	 * conclusive no. These must NOT be remembered as rejected: a flaky home
	 * server relay or a target server requiring authorized fetch would
	 * otherwise permanently blacklist a handle that was never actually ruled
	 * out, and the next Re-check should try it again.
	 */
	inconclusive: number;
}

/**
 * Tier 3, on demand. Probes each handle over WebFinger (`rel=self` →
 * `type === "Group"`, fail-closed) and returns the confirmed Group actors.
 * Sequential on purpose: a burst of cross-origin requests is what this whole
 * tier is avoiding.
 */
export async function probeGroupCandidates(
	accts: readonly string[],
	signal?: AbortSignal
): Promise<RecheckResult> {
	const found: Entity.Account[] = [];
	const confirmedNotGroup: string[] = [];
	let inconclusive = 0;
	for (const acct of accts) {
		try {
			found.push(await resolveGroupViaWebFinger(acct, signal));
		} catch (e) {
			if (e instanceof NotAGroupError) confirmedNotGroup.push(acct);
			else inconclusive += 1;
		}
	}
	return { found, confirmedNotGroup, inconclusive };
}

// --- Lemmy peer enrichment (issue #57, read-only) ---
//
// Cold Lemmy communities are relay-bot Group actors whose Mastodon-side
// outbox is empty until a local user follows them, so `getGroupTimeline`
// correctly returns `[]` for an active community. The community's own
// Lemmy API is public and anonymous: no login, no JWT, raw `fetch`
// through `gateFetch` (never `lemmy-js-client`: it bypasses the gate).
// Everything here fails closed to the existing empty state.

/** Prefix marking a synthesized id; a bare numeric Lemmy id must never reach megalodon. */
export const LEMMY_STATUS_PREFIX = 'lemmy:';
/** Probe timeout: a dead peer must not stall the page. */
const LEMMY_PROBE_TIMEOUT_MS = 5000;
/** Page size matching the outbox read (~20). */
const LEMMY_POSTS_PAGE_SIZE = 20;

export interface LemmyPerson {
	id?: number;
	name?: string;
	display_name?: string;
	avatar?: string | null;
	actor_id?: string;
	banned?: boolean;
}

export interface LemmyPost {
	id?: number;
	name?: string;
	url?: string | null;
	body?: string | null;
	published?: string;
	updated?: string | null;
	ap_id?: string;
	nsfw?: boolean;
	removed?: boolean;
	deleted?: boolean;
	embed_title?: string | null;
	embed_description?: string | null;
	thumbnail_url?: string | null;
}

export interface LemmyPostCounts {
	comments?: number;
	score?: number;
	upvotes?: number;
	downvotes?: number;
}

export interface LemmyPostView {
	post?: LemmyPost;
	creator?: LemmyPerson;
	counts?: LemmyPostCounts;
}

export interface LemmyPostsResult {
	posts: LemmyPostView[];
	/** Absent when the peer has no further pages. */
	nextPage: string | null;
}

export interface LemmyProvenance {
	domain: string;
	postId: number;
	url: string;
}

/** An `Entity.Status` synthesized from a Lemmy post, read-only by provenance. */
export type LemmySourcedStatus = Entity.Status & { lemmyProvenance: LemmyProvenance };

/** True for synthesized Lemmy ids; never send these to megalodon actions. */
export function isLemmySourcedId(id: string): boolean {
	return id.startsWith(LEMMY_STATUS_PREFIX);
}

/**
 * Probe whether `domain` speaks the Lemmy v3 API. Short timeout,
 * fail-closed: any throw or non-Lemmy shape reads as `false`.
 */
export async function isLemmyPeer(domain: string): Promise<boolean> {
	try {
		const signal = AbortSignal.timeout(LEMMY_PROBE_TIMEOUT_MS);
		const res = await gateFetch(`https://${domain}/api/v3/site`, {
			priority: 'background',
			headers: { Accept: 'application/json' },
			signal
		});
		if (!res.ok) return false;
		const site = (await res.json()) as { site_view?: unknown; version?: unknown };
		return site !== null && typeof site === 'object' && ('site_view' in site || 'version' in site);
	} catch {
		return false;
	}
}

export interface LemmyPostsOptions {
	limit?: number;
	pageCursor?: string | null;
}

/**
 * Read-only post list for a community. `name` is the plain community
 * name (never `name@domain`). Returns raw views plus the `next_page`
 * cursor, never interleaved with Mastodon `max_id`.
 */
export async function getLemmyCommunityPosts(
	name: string,
	domain: string,
	options: LemmyPostsOptions = {}
): Promise<LemmyPostsResult> {
	const plainName = name.includes('@') ? parseAcct(name).name : name;
	const limit = options.limit ?? LEMMY_POSTS_PAGE_SIZE;
	const params = new URLSearchParams({
		community_name: plainName,
		sort: 'New',
		limit: String(limit)
	});
	if (options.pageCursor) params.set('page_cursor', options.pageCursor);
	const res = await gateFetch(`https://${domain}/api/v3/post/list?${params.toString()}`, {
		priority: 'background',
		headers: { Accept: 'application/json' },
		signal: AbortSignal.timeout(LEMMY_PROBE_TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`Request failed with status ${res.status}.`);
	const data = (await res.json()) as { posts?: LemmyPostView[]; next_page?: unknown };
	const nextPage = typeof data.next_page === 'string' && data.next_page ? data.next_page : null;
	return { posts: Array.isArray(data.posts) ? data.posts : [], nextPage };
}

function escapeHtmlText(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Map a Lemmy `PostView` to an `Entity.Status`. `null` for
 * removed/deleted posts (filtered by the caller). Counts are
 * approximations across differing semantics; link-posts (empty body +
 * URL) keep the URL visible with a card synthesized from the embed
 * fields. Peer accounts are synthesized inline, never written to
 * `acctCache`. Reads defensively: v3 field shapes drift by version.
 */
export function lemmyPostToStatus(view: LemmyPostView, domain: string): LemmySourcedStatus | null {
	const post = view?.post;
	if (!post || typeof post.id !== 'number' || post.removed || post.deleted) return null;

	const title = typeof post.name === 'string' ? post.name : '';
	const body = typeof post.body === 'string' ? post.body : '';
	// `post.url` is peer-controlled and ends up in `window.open()` via
	// StatusCard's link preview, so it gets the same scheme allowlist as inline
	// body links: a Lemmy `javascript:` url is as hostile as one in the body.
	// Resolved against the peer so a relative link never falls back to the
	// Activity+ origin. An unsafe or unparseable url drops the link, not the
	// post: the body still renders, it just carries no clickable card.
	const linkUrl = typeof post.url === 'string' ? resolveHref(post.url, `https://${domain}`) : null;

	// Embed fields are read before the body so the "does this become a card?"
	// decision can gate the trailing-URL paragraph (issue #60).
	const embedTitle = typeof post.embed_title === 'string' ? post.embed_title : '';
	const embedDescription = typeof post.embed_description === 'string' ? post.embed_description : '';
	const thumbnail = typeof post.thumbnail_url === 'string' ? post.thumbnail_url : null;
	const willHaveCard = Boolean(linkUrl && (embedTitle || embedDescription || thumbnail));

	const parts: string[] = [];
	if (title) parts.push(`<strong>${escapeHtmlText(title)}</strong>`);
	if (body) parts.push(renderMarkdown(body, { baseUrl: `https://${domain}` }));
	if (linkUrl && !willHaveCard) parts.push(renderMarkdown(linkUrl, { baseUrl: `https://${domain}` }));
	const content = sanitizeHtml(parts.join('<br><br>') || escapeHtmlText(title));

	const creator = view.creator ?? {};
	const creatorName = typeof creator.name === 'string' && creator.name ? creator.name : 'unknown';
	const creatorDisplay =
		typeof creator.display_name === 'string' && creator.display_name
			? creator.display_name
			: creatorName;
	const creatorAvatar = typeof creator.avatar === 'string' ? creator.avatar : '';
	const creatorId = typeof creator.id === 'number' ? creator.id : 0;
	const creatorUrl =
		typeof creator.actor_id === 'string' && creator.actor_id
			? creator.actor_id
			: `https://${domain}/u/${creatorName}`;
	const account: Entity.Account = {
		id: `${LEMMY_STATUS_PREFIX}${domain}:user:${creatorId}`,
		username: creatorName,
		acct: `${creatorName}@${domain}`,
		display_name: creatorDisplay,
		locked: false,
		group: false,
		noindex: false,
		suspended: null,
		limited: null,
		created_at: '',
		followers_count: 0,
		following_count: 0,
		statuses_count: 0,
		note: '',
		url: creatorUrl,
		avatar: creatorAvatar,
		avatar_static: creatorAvatar,
		header: '',
		header_static: '',
		emojis: [],
		moved: null,
		fields: [],
		bot: null
	};

	const counts = view.counts ?? {};
	const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
	const postUrl =
		typeof post.ap_id === 'string' && post.ap_id ? post.ap_id : `https://${domain}/post/${post.id}`;
	const createdAt = typeof post.published === 'string' && post.published ? post.published : new Date().toISOString();

	return {
		id: `${LEMMY_STATUS_PREFIX}${domain}:${post.id}`,
		uri: postUrl,
		url: postUrl,
		account,
		in_reply_to_id: null,
		in_reply_to_account_id: null,
		reblog: null,
		content,
		plain_content: null,
		created_at: createdAt,
		edited_at: null,
		emojis: [],
		replies_count: num(counts.comments),
		reblogs_count: num(counts.score),
		favourites_count: num(counts.upvotes),
		reblogged: false,
		favourited: false,
		muted: false,
		sensitive: post.nsfw === true,
		spoiler_text: '',
		visibility: 'public',
		media_attachments: [],
		mentions: [],
		tags: [],
		card:
			linkUrl && (embedTitle || embedDescription || thumbnail)
				? {
						url: linkUrl,
						title: embedTitle || linkUrl,
						description: embedDescription,
						type: 'link',
						image: thumbnail,
						author_name: null,
						author_url: null,
						provider_name: null,
						provider_url: null,
						html: null,
						width: null,
						height: null,
						embed_url: null,
						blurhash: null
					}
				: null,
		poll: null,
		application: { name: 'Lemmy' },
		language: null,
		pinned: null,
		emoji_reactions: [],
		quote: null,
		quote_approval: { automatic: [], manual: [], current_user: 'none' },
		bookmarked: false,
		lemmyProvenance: { domain, postId: post.id, url: postUrl }
	};
}
