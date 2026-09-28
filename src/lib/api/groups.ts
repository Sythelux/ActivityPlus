/**
 * Groups facade.
 *
 * megalodon has NO groups API (verified against v10.3.0, see the research
 * comment on issue #2). A group is an ActivityPub actor of type `Group`, so
 * the whole feature is built on the Account + Follow primitives plus one tiny
 * raw fetch (WebFinger). Groups work on ANY server, there is no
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
 * - timeline:    getAccountStatuses(groupId), the actor's outbox IS the
 *                group history.
 * - join/leave:  followAccount / unfollowAccount (most group servers accept
 *                follows automatically; locked groups answer with `requested`).
 * - membership:  getRelationship(groupId).following.
 * - members:     getAccountFollowers(groupId) + followers_count.
 * - post:        postStatus mentioning @group@domain in a public post; the
 *                group then boosts it to its members.
 * - discover:    `discoverGroups()` turns the user's group providers
 *                (Settings) into suggestions, see below.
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
 * Resolve a group by handle. Primary path is the home server's account
 * search (the existing `getAccountByAcct`); when that misses, fall back to a
 * raw RFC 7033 WebFinger lookup on the home server domain for a Group actor.
 */
export async function resolveGroupAcct(acct: string): Promise<Entity.Account> {
	try {
		return await getAccountByAcct(acct);
	} catch (primaryErr) {
		try {
			return await resolveGroupViaWebFinger(acct);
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

async function fetchJson(url: string, accept: string, signal?: AbortSignal): Promise<unknown> {
	const res = await gateFetch(url, { priority: 'background', headers: { Accept: accept }, signal });
	if (!res.ok) throw new Error(`Request failed with status ${res.status}.`);
	return res.json();
}

/**
 * Fetch and parse a WebFinger JRD for `resource` from one base URL. Returns
 * `null` when the endpoint 404s or is unreachable, so the caller can try the
 * next candidate host instead of aborting on the first miss.
 */
async function fetchWebFinger(base: string, resource: string): Promise<WebFingerJrd | null> {
	const url = `${base}/.well-known/webfinger?resource=${encodeURIComponent(resource)}`;
	try {
		return (await fetchJson(url, 'application/jrd+json')) as WebFingerJrd;
	} catch {
		return null;
	}
}

/**
 * RFC 7033 WebFinger fallback: resolve `acct:name@domain`, follow the
 * `rel="self"` ActivityPub link, and require the actor to be a Group.
 *
 * Two candidate hosts are tried, in order:
 * 1. **The home server** (`mastodonServerUri`), same-origin, no CORS, and it
 *    answers for accounts it already knows. This is *not enough* for remote
 *    groups: Mastodon does not proxy WebFinger for them. Verified live:
 *    `mastodon.social/.well-known/webfinger?resource=acct:x@lemmy.world`
 *    returns **404**.
 * 2. **The target domain itself**, the authoritative source. The same query
 *    on the community's own host (e.g. `lemmy.world`) returns **200** with
 *    `rel="self"` → `application/activity+json`. This is the path that
 *    actually resolves remote Group actors; the previous code only ever
 *    queried the home server, which is why remote handle searches 404'd.
 */
export async function resolveGroupViaWebFinger(acct: string): Promise<Entity.Account> {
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
		const jrd = await fetchWebFinger(base, resource);
		self = selectWebFingerSelfLink(jrd?.links);
		if (self?.href) break;
	}
	if (!self?.href) {
		throw new Error(`@${acct} has no resolvable ActivityPub profile.`);
	}

	let actor: Record<string, unknown>;
	try {
		actor = (await fetchJson(self.href, 'application/activity+json')) as Record<string, unknown>;
	} catch {
		throw new Error(`@${acct} was not found.`);
	}

	// Fail closed: the actor MUST declare `type: "Group"`. A missing type is a
	// rejection, not an acceptance (the module contract is Group-only).
	if (typeof actor.type !== 'string' || actor.type.toLowerCase() !== 'group') {
		throw new Error(`@${acct} is not a group actor.`);
	}

	return actorToAccount(actor, name, targetDomain);
}

/**
 * Map an ActivityPub actor document to the subset of `Entity.Account` the
 * groups UI needs (avatar, name, handle, counts). Follower/status
 * counts are unknown from a bare actor document, they read as 0.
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
 * not carry them, the UI shows a neutral cover / omits the count rather than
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
}

/** How many suggestions to take from one provider. */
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

/**
 * Groups hosted on a server. Tries the Mastodon-compatible profile directory
 * first (keeping accounts flagged `group`), then Lemmy's community list
 * Lemmy communities are Group actors that Mastodon users can follow.
 */
async function listProviderGroups(domain: string): Promise<GroupSuggestion[]> {
	try {
		const dir = (await fetchJson(
			`https://${domain}/api/v1/directory?local=true&order=active&limit=80`,
			'application/json'
		)) as DirectoryAccount[];
		const groups = Array.isArray(dir) ? dir.filter((a) => a.group && a.username) : [];
		if (groups.length) {
			return groups.slice(0, SUGGESTIONS_PER_PROVIDER).map((a) => ({
				acct: `${a.username}@${domain}`,
				name: a.display_name || a.username!,
				avatar: a.avatar ?? '',
				header: a.header ?? '',
				followers_count: a.followers_count,
				statuses_count: a.statuses_count
			}));
		}
	} catch {
		// not a Mastodon-compatible directory, try Lemmy
	}
	const lemmy = (await fetchJson(
		`https://${domain}/api/v3/community/list?type_=Local&sort=Active&limit=${SUGGESTIONS_PER_PROVIDER}`,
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
 * Turn the user's group providers into suggestions. Handles become one
 * suggestion each without a request; domains are listed via the provider's
 * public API. A provider that fails never blocks the others.
 */
export async function discoverGroups(providers: readonly string[]): Promise<ProviderResult[]> {
	return Promise.all(
		providers.map(async (entry): Promise<ProviderResult> => {
			const parsed = parseProvider(entry);
			if (!parsed) return { provider: entry, suggestions: [], error: 'Not a group handle or server domain.' };
			if (parsed.kind === 'handle') {
				return {
					provider: entry,
					suggestions: [{ acct: parsed.acct, name: parseAcct(parsed.acct).name, avatar: '' }],
					error: null
				};
			}
			try {
				const suggestions = await listProviderGroups(parsed.domain);
				return {
					provider: parsed.domain,
					suggestions,
					error: suggestions.length ? null : 'No public groups listed.'
				};
			} catch {
				return { provider: parsed.domain, suggestions: [], error: 'Could not be reached.' };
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
