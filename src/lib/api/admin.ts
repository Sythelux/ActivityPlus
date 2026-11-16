import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { appCall } from './index';
import { getSNSSync, supportsAdmin, type SNSType } from './detect';
import { adminFlagKey, clearAdminFlagCache } from './adminFlagCache';
import { gateFetch, noteBudgetHeaders, type RequestPriority } from './http';

export { clearAdminFlagCache };

export type AdminRole = 'admin' | 'moderator' | 'user';

/**
 * The three admin API dialects the panel speaks. Everything that differs per
 * server lives in this file; the page asks `adminCapabilities()` what it may
 * offer and never looks at the server itself.
 *
 * - `mastodon`: Mastodon-shaped `/api/v1/admin/accounts` (Mastodon 4.x, and the
 *   best guess for Friendica/Firefish, which `detect.ts` also tells apart).
 * - `gotosocial`: the same endpoints and account shape, with narrower
 *   semantics (exact-match filters, no unsuspend, no role API).
 * - `pleroma`: Pleroma and Akkoma, which have no `/api/v1/admin/accounts` at all
 *   and use `/api/v1/pleroma/admin/users`.
 */
export type AdminFamily = 'mastodon' | 'gotosocial' | 'pleroma';

export function adminFamilyOf(sns: SNSType): AdminFamily {
	if (sns === 'gotosocial') return 'gotosocial';
	if (sns === 'pleroma') return 'pleroma';
	return 'mastodon';
}

export interface AdminCapabilities {
	/** An admin can change another account's role through the API. */
	canSetRole: boolean;
	/** The API can lift a suspension (GoToSocial's suspend is one-way). */
	canUnsuspend: boolean;
	/** The API can change the instance's title and descriptions. */
	canEditInstance: boolean;
	/**
	 * The server's own account filter matches partial text. When false the
	 * page narrows the loaded rows itself (and pulls pages while it does).
	 */
	serverFilterIsPartial: boolean;
}

const CAPABILITIES: Record<AdminFamily, AdminCapabilities> = {
	// Mastodon has no role or instance-settings REST API (roles and settings
	// are changed in its web admin); its `username`/`display_name` filters are
	// prefix matches.
	mastodon: { canSetRole: false, canUnsuspend: true, canEditInstance: false, serverFilterIsPartial: true },
	// GoToSocial: roles are changed with the CLI, `POST .../action` only takes
	// `suspend`, filters are exact (`username = ?`), but `PATCH /api/v1/instance`
	// edits title, short description and description.
	gotosocial: { canSetRole: false, canUnsuspend: false, canEditInstance: true, serverFilterIsPartial: false },
	// Pleroma/Akkoma: `permission_group/{admin,moderator}` grants and revokes
	// roles; instance settings live in config (or an opt-in DB config API we do
	// not touch), `query` is a partial search.
	pleroma: { canSetRole: true, canUnsuspend: true, canEditInstance: false, serverFilterIsPartial: true }
};

export function adminCapabilities(family: AdminFamily): AdminCapabilities {
	return CAPABILITIES[family];
}

/** One account row, normalised from whichever dialect the server speaks. */
export interface AdminAccount {
	id: string;
	username: string;
	/** `null` for a local account. */
	domain: string | null;
	/** `@user` for local, `@user@domain` for remote. */
	handle: string;
	/** What the server's own endpoints take to address the account (Pleroma: its nickname). */
	key: string;
	displayName: string;
	avatar: string;
	role: AdminRole;
	locked: boolean;
	suspended: boolean;
	/** Server plumbing (instance actor, relay, fetch actor): not a person, no controls. */
	system: boolean;
}

export type AccountOrigin = 'local' | 'remote';

export interface AdminAccountPage {
	accounts: AdminAccount[];
	/** Opaque cursor for the next page, or `null` when this was the last. */
	next: string | null;
}

export interface InstanceSettings {
	title: string;
	shortDescription: string;
	description: string;
	/** `null` when the server does not say. */
	registrations: boolean | null;
	approvalRequired: boolean | null;
}

export interface InstancePatch {
	title?: string;
	shortDescription?: string;
	description?: string;
}

function requireAuth(): { base: string; token: string } {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) throw new Error('No server configured.');
	if (!accessToken) throw new Error('Not authenticated.');
	return { base: mastodonServerUri.replace(/\/+$/, ''), token: accessToken };
}

export function isInsufficientScopeMessage(msg: string): boolean {
	const m = msg.toLowerCase();
	return m.includes('insufficient') && m.includes('scope');
}

async function adminRequest<T>(
	path: string,
	init: RequestInit = {},
	priority: RequestPriority = 'view'
): Promise<{ data: T; link: string | null }> {
	const { base, token } = requireAuth();
	const res = await gateFetch(`${base}${path}`, {
		...init,
		priority,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`,
			...(init.headers as Record<string, string> | undefined)
		}
	});
	noteBudgetHeaders(res);
	if (!res.ok) {
		const text = await res.text().catch(() => '');
		const raw = text || `Admin request failed: ${res.status}`;
		if (isInsufficientScopeMessage(raw)) throw new Error('insufficient_scope');
		throw new Error(raw);
	}
	const link = res.headers.get('Link');
	if (res.status === 204) return { data: undefined as T, link };
	return { data: (await res.json()) as T, link };
}

async function adminFetch<T>(path: string, init: RequestInit = {}, priority: RequestPriority = 'view'): Promise<T> {
	return (await adminRequest<T>(path, init, priority)).data;
}

export function getAdminSNS(): SNSType {
	const { mastodonServerUri } = get(auth);
	return getSNSSync(mastodonServerUri);
}

export function adminSupported(): boolean {
	return supportsAdmin(getAdminSNS());
}

export function hasAdminRole(acct: Entity.Account): boolean {
	const raw = acct as unknown as Record<string, unknown>;
	const roleVal = raw.role;
	if (typeof roleVal === 'string' && roleVal.toLowerCase() === 'admin') return true;
	if (roleVal && typeof roleVal === 'object') {
		const r = roleVal as Record<string, unknown>;
		const name = (r.name ?? r.role) as unknown;
		if (typeof name === 'string' && name.toLowerCase() === 'admin') return true;
		const perms = r.permissions;
		if (typeof perms === 'number' && perms > 0) {
			// GoToSocial/Firefish encode admin via permissions bitmask, non-zero + name check already done
		}
	}
	if (raw.admin === true) return true;
	if ((raw as Record<string, unknown>).is_admin === true) return true;
	if ((raw as Record<string, unknown>).isAdmin === true) return true;
	// Pleroma/Akkoma: `is_admin` or `privileged` style flags
	if ((raw as Record<string, unknown>).privileged === true) return true;
	return false;
}

// --- Admin-flag cache (request-budget Fix 4) ---
//
// `isAdmin()` runs on every layout mount. For non-admins it used to fire two
// admin probes + `verify_credentials` on each load. The result is persisted
// per server + account for ~24h so repeat visits cost zero requests.
// A 429 / open breaker is "unknown, stop probing": return false WITHOUT
// caching, so a throttled probe never locks the flag in.

const ADMIN_FLAG_TTL_MS = 24 * 60 * 60 * 1000;

interface AdminFlagEntry {
	value: boolean;
	ts: number;
}

function adminFlagContext(): { server: string; accountId: string } | null {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		if (!server || !accountId) return null;
		return { server, accountId };
	} catch {
		return null;
	}
}

function readAdminFlag(): boolean | null {
	if (typeof localStorage === 'undefined') return null;
	const ctx = adminFlagContext();
	if (!ctx) return null;
	try {
		const raw = localStorage.getItem(adminFlagKey(ctx.server, ctx.accountId));
		if (!raw) return null;
		const entry = JSON.parse(raw) as AdminFlagEntry;
		if (typeof entry.value !== 'boolean' || typeof entry.ts !== 'number') return null;
		if (Date.now() - entry.ts > ADMIN_FLAG_TTL_MS) {
			localStorage.removeItem(adminFlagKey(ctx.server, ctx.accountId));
			return null;
		}
		return entry.value;
	} catch {
		return null;
	}
}

function writeAdminFlag(value: boolean): void {
	if (typeof localStorage === 'undefined') return;
	const ctx = adminFlagContext();
	if (!ctx) return;
	try {
		const entry: AdminFlagEntry = { value, ts: Date.now() };
		localStorage.setItem(adminFlagKey(ctx.server, ctx.accountId), JSON.stringify(entry));
	} catch {
		// quota / private mode, the flag just won't persist
	}
}

/** Clear all cached admin flags (logout / admin re-login washes the grant). */
// (implementation lives in ./adminFlagCache, re-exported above for callers)

/** A 429 / rate-limit means "unknown, stop probing", never cache it. */
function isRateLimitedError(err: unknown): boolean {
	if (typeof err !== 'object' || err === null) return false;
	const status = (err as { response?: { status?: unknown }; status?: unknown }).response?.status;
	if (status === 429) return true;
	if ((err as { status?: unknown }).status === 429) return true;
	const msg = err instanceof Error ? err.message : String(err);
	return isRateLimitedMessage(msg);
}
function isRateLimitedMessage(msg: string): boolean {
	const m = msg.toLowerCase();
	return (
		m.includes('429') || m.includes('rate limit') || m.includes('ratelimit') || m.includes('too many requests')
	);
}

export async function isAdmin(): Promise<boolean> {
	if (!adminSupported()) return false;
	// Fast-path: account role (covers GoToSocial tokens without admin scope).
	// Persist it so repeat visits skip the probes entirely.
	try {
		const cached = get(auth).currentUserAccount;
		if (cached && hasAdminRole(cached)) {
			writeAdminFlag(true);
			return true;
		}
	} catch {
		// ignore
	}
	// Persisted probe result (per server + account, ~24h).
	const persisted = readAdminFlag();
	if (persisted !== null) return persisted;
	// Probe admin-only endpoints, try Mastodon shape then GoToSocial shape
	const probes = ['/api/v1/admin/accounts?limit=1', '/api/v1/admin/accounts?limit=1&origin=local'];
	for (const p of probes) {
		try {
			await adminFetch<unknown>(p, {}, 'background');
			writeAdminFlag(true);
			return true;
		} catch (e) {
			const msg = e instanceof Error ? e.message : '';
			if (msg === 'insufficient_scope') {
				// token is admin on server but lacks scope, keep panel visible so UI can show re-login banner
				writeAdminFlag(true);
				return true;
			}
			// 429 / open breaker: unknown, stop probing, never cache this.
			if (isRateLimitedError(e)) return false;
			if (msg.includes('403') || msg.includes('401')) {
				writeAdminFlag(false);
				return false;
			}
			// 404/422 on GoToSocial without admin scope, fall through to role check
			if (msg.includes('404') || msg.includes('422')) continue;
			// other transient errors, try next probe
			continue;
		}
	}
	try {
		return await appCall(async (client) => {
			const res = await client.verifyAccountCredentials();
			const admin = hasAdminRole(res.data as Entity.Account);
			// A successful verify is definitive either way, cache it.
			writeAdminFlag(admin);
			return admin;
		});
	} catch (e) {
		// A throttled verify is unknown, not "not admin", don't cache.
		if (isRateLimitedError(e)) return false;
		// ignore transient failures (uncached `false` below, retried next mount)
	}
	return false;
}


// --- Account rows ---

type Raw = Record<string, unknown>;

const asRecord = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
const asString = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Mastodon's permission bits that matter for telling a role apart. */
const MASTODON_ADMINISTRATOR = 1 << 0;
/**
 * Any of these without ADMINISTRATOR is a moderator: view audit log (1<<2),
 * manage reports (1<<4), federation (1<<5), blocks (1<<7), appeals (1<<9),
 * users (1<<10), user access (1<<18). Mastodon's stock Moderator role is 1308
 * (audit log, dashboard, reports, taxonomies, appeals, users).
 */
const MASTODON_STAFF_BITS =
	(1 << 2) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 9) | (1 << 10) | (1 << 18);

/**
 * The role of a Mastodon/GoToSocial admin account: `role` is an object with a
 * custom (on Mastodon) name and a permission bitmask sent as a string. The
 * bitmask decides when it is set, because role names are free text on
 * Mastodon ("Owner", "Trust & Safety"); the name only breaks a tie when the
 * server sends no permissions. GoToSocial's `admin`/`moderator` roles carry
 * the equivalent bitmasks, so one rule covers both.
 */
export function roleFromMastodon(role: unknown): AdminRole {
	if (typeof role === 'string') return roleFromName(role);
	const r = asRecord(role);
	const raw = r.permissions;
	const perms = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number.parseInt(raw, 10) : NaN;
	if (Number.isFinite(perms) && perms > 0) {
		if (perms & MASTODON_ADMINISTRATOR) return 'admin';
		if (perms & MASTODON_STAFF_BITS) return 'moderator';
		return 'user';
	}
	return roleFromName(asString(r.name));
}

function roleFromName(name: string): AdminRole {
	const n = name.trim().toLowerCase();
	if (n === 'admin' || n === 'administrator' || n === 'owner') return 'admin';
	if (n === 'moderator' || n === 'mod') return 'moderator';
	return 'user';
}

const SYSTEM_USERNAMES = new Set(['instance.actor', 'internal.fetch', 'mastodon.internal', 'relay']);

function isSystemActor(username: string, domain: string | null, serverHost: string, actorType: string): boolean {
	if (actorType === 'Application') return true;
	const u = username.toLowerCase();
	if (SYSTEM_USERNAMES.has(u)) return true;
	// GoToSocial's own instance account is a local account named after the host.
	return domain === null && serverHost !== '' && u === serverHost.toLowerCase();
}

function hostOf(url: string): string {
	try {
		return new URL(url).hostname;
	} catch {
		return '';
	}
}

/**
 * One normaliser for every dialect (`/api/v1/admin/accounts` on Mastodon and
 * GoToSocial, `/api/v1/pleroma/admin/users` on Pleroma/Akkoma). `serverHost`
 * is the signed-in server's host, used to spot its own instance account.
 */
export function toAdminAccount(raw: unknown, family: AdminFamily, serverHost = ''): AdminAccount {
	const r = asRecord(raw);
	if (family === 'pleroma') {
		const nickname = asString(r.nickname);
		const at = nickname.indexOf('@');
		const username = at === -1 ? nickname : nickname.slice(0, at);
		let domain: string | null = at === -1 ? null : nickname.slice(at + 1);
		if (r.local === false && !domain) domain = hostOf(asString(r.url)) || null;
		if (r.local === true) domain = null;
		const roles = asRecord(r.roles);
		return {
			id: asString(r.id),
			username,
			domain,
			handle: domain ? `@${username}@${domain}` : `@${username}`,
			key: nickname,
			displayName: asString(r.display_name) || username,
			avatar: asString(r.avatar),
			role: roles.admin === true ? 'admin' : roles.moderator === true ? 'moderator' : 'user',
			locked: false,
			suspended: r.is_active === false,
			system: isSystemActor(username, domain, serverHost, asString(r.actor_type))
		};
	}
	const account = asRecord(r.account);
	const username = asString(r.username) || asString(account.username);
	const domain = asString(r.domain) || null;
	const id = asString(r.id) || asString(account.id);
	return {
		id,
		username,
		domain,
		handle: domain ? `@${username}@${domain}` : `@${username}`,
		key: id,
		displayName: asString(account.display_name) || username,
		avatar: asString(account.avatar),
		role: domain ? 'user' : roleFromMastodon(r.role),
		locked: account.locked === true,
		suspended: r.suspended === true,
		system: isSystemActor(username, domain, serverHost, account.bot === true ? 'Application' : '')
	};
}

/** True when the row matches the filter text by name, handle or domain. */
export function accountMatches(account: AdminAccount, query: string): boolean {
	const q = query.trim().toLowerCase().replace(/^@/, '');
	if (!q) return true;
	return [account.displayName, account.username, account.handle.slice(1), account.domain ?? ''].some((v) =>
		v.toLowerCase().includes(q)
	);
}

export const ADMIN_PAGE_SIZE = 40;

/** `user`, `@user`, `user@domain`: a handle, not free text. */
function parseHandle(q: string): { username: string; domain: string | null } | null {
	const m = /^@?([\w.-]+)(?:@([\w.-]+))?$/.exec(q.trim());
	return m ? { username: m[1], domain: m[2] ?? null } : null;
}

/**
 * The list request for a server family. What the server can narrow honestly:
 *
 * - Mastodon: `username` / `display_name` are prefix matches, `by_domain`
 *   exact; the free-text filter picks `username` for a handle and
 *   `display_name` otherwise.
 * - GoToSocial: the same names but exact matches, so only a complete
 *   `user@domain` handle is sent (it finds that one account on any page);
 *   plain text is narrowed over the loaded rows by the page instead.
 * - Pleroma/Akkoma: `query` is a partial search over nickname, name and email.
 *
 * Neither Mastodon nor GoToSocial has a `q` parameter.
 */
export function buildAccountsRequest(
	family: AdminFamily,
	opts: { q?: string; origin: AccountOrigin; cursor?: string | null; limit?: number }
): string {
	const qs = new URLSearchParams();
	const limit = opts.limit ?? ADMIN_PAGE_SIZE;
	const q = (opts.q ?? '').trim();
	if (family === 'pleroma') {
		qs.set('page', opts.cursor ?? '1');
		qs.set('page_size', String(limit));
		qs.set('filters', opts.origin === 'local' ? 'local' : 'external');
		if (q) qs.set('query', q);
		return `/api/v1/pleroma/admin/users?${qs.toString()}`;
	}
	qs.set('limit', String(limit));
	if (opts.origin === 'local') qs.set('local', 'true');
	else qs.set('remote', 'true');
	if (opts.cursor) qs.set('max_id', opts.cursor);
	if (q) {
		const handle = parseHandle(q);
		if (family === 'mastodon') {
			if (handle) {
				qs.set('username', handle.username);
				if (handle.domain) qs.set('by_domain', handle.domain);
			} else {
				qs.set('display_name', q);
			}
		} else if (handle?.domain) {
			qs.set('username', handle.username);
			qs.set('by_domain', handle.domain);
		}
	}
	return `/api/v1/admin/accounts?${qs.toString()}`;
}

/** `max_id` of the `rel="next"` entry of a Link header, or `null`. */
export function nextCursorFromLink(link: string | null): string | null {
	if (!link) return null;
	for (const part of link.split(',')) {
		if (!/rel="?next"?/.test(part)) continue;
		const m = /<([^>]+)>/.exec(part);
		if (!m) continue;
		try {
			return new URL(m[1]).searchParams.get('max_id');
		} catch {
			return null;
		}
	}
	return null;
}

/**
 * The next-page cursor for a Link-paged admin list. GoToSocial sends a
 * `rel="next"` link even when the page came back short (2 rows of 40), which
 * drew a "Load more" that loaded nothing. A short page is the last page.
 */
export function nextFromLinkPage(rowCount: number, limit: number, link: string | null): string | null {
	return rowCount >= limit ? nextCursorFromLink(link) : null;
}

export async function listAdminAccounts(opts: {
	q?: string;
	origin?: AccountOrigin;
	cursor?: string | null;
	limit?: number;
}): Promise<AdminAccountPage> {
	if (!adminSupported()) throw new Error('Admin panel is not supported on Pixelfed.');
	const family = adminFamilyOf(getAdminSNS());
	const limit = opts.limit ?? ADMIN_PAGE_SIZE;
	const origin = opts.origin ?? 'local';
	const path = buildAccountsRequest(family, { q: opts.q, origin, cursor: opts.cursor, limit });
	const host = hostOf(get(auth).mastodonServerUri ?? '');
	const { data, link } = await adminRequest<unknown>(path);
	if (family === 'pleroma') {
		const body = asRecord(data);
		const users = Array.isArray(body.users) ? body.users : [];
		const page = Number.parseInt(opts.cursor ?? '1', 10) || 1;
		const size = typeof body.page_size === 'number' ? body.page_size : limit;
		const count = typeof body.count === 'number' ? body.count : 0;
		return {
			accounts: users.map((u) => toAdminAccount(u, family, host)),
			next: page * size < count ? String(page + 1) : null
		};
	}
	const rows = Array.isArray(data) ? data : [];
	return {
		accounts: rows.map((u) => toAdminAccount(u, family, host)),
		next: nextFromLinkPage(rows.length, limit, link)
	};
}

// --- Account actions ---

/** Suspend or lift a suspension; where the server cannot lift it the page never offers it. */
export async function setAccountSuspended(account: AdminAccount, suspend: boolean): Promise<void> {
	const family = adminFamilyOf(getAdminSNS());
	if (family === 'pleroma') {
		await adminFetch(
			`/api/v1/pleroma/admin/users/${suspend ? 'deactivate' : 'activate'}`,
			{ method: 'PATCH', body: JSON.stringify({ nicknames: [account.key] }) },
			'user'
		);
		return;
	}
	const id = encodeURIComponent(account.id);
	if (suspend) {
		await adminFetch(`/api/v1/admin/accounts/${id}/action`, { method: 'POST', body: JSON.stringify({ type: 'suspend' }) }, 'user');
		return;
	}
	if (!CAPABILITIES[family].canUnsuspend) throw new Error('This server cannot lift a suspension through its API.');
	await adminFetch(`/api/v1/admin/accounts/${id}/unsuspend`, { method: 'POST' }, 'user');
}

/**
 * Change an account's role. Only Pleroma/Akkoma has an API for it
 * (`permission_group/{admin,moderator}`); Mastodon and GoToSocial do not, so
 * the page never shows the control there and this refuses rather than guess.
 */
export async function setAccountRole(account: AdminAccount, role: AdminRole): Promise<void> {
	const family = adminFamilyOf(getAdminSNS());
	if (!CAPABILITIES[family].canSetRole) throw new Error('This server cannot change roles through its API.');
	const nick = encodeURIComponent(account.key);
	const groups: AdminRole[] = ['admin', 'moderator'];
	// Grant the new group first so the account is never left without staff rights mid-change.
	const ordered = [...groups].sort((a) => (a === role ? -1 : 1));
	for (const group of ordered) {
		const want = role === group;
		const has = account.role === group;
		if (want === has) continue;
		await adminFetch(
			`/api/v1/pleroma/admin/users/${nick}/permission_group/${group}`,
			{ method: want ? 'POST' : 'DELETE' },
			'user'
		);
	}
}

// --- Instance ---

function stripHtml(html: string): string {
	return html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
		.replace(/<[^>]*>/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&')
		.trim();
}

const asBool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

/**
 * Real values for the Instance tab, from the v2 instance (nested
 * `registrations`) and/or the v1 one (flat booleans; GoToSocial's v1 also
 * carries the raw `short_description_text` / `description_text` an edit form
 * needs, where v2's `description` is the rendered short description).
 */
export function toInstanceSettings(family: AdminFamily, v1: unknown, v2: unknown): InstanceSettings {
	const one = asRecord(v1);
	const two = asRecord(v2);
	const regs = asRecord(two.registrations);
	const registrations = asBool(regs.enabled) ?? asBool(one.registrations);
	const approvalRequired = asBool(regs.approval_required) ?? asBool(one.approval_required);
	const title = asString(two.title) || asString(one.title);
	if (family === 'gotosocial') {
		return {
			title,
			shortDescription:
				asString(one.short_description_text) ||
				asString(two.description_text) ||
				stripHtml(asString(one.short_description) || asString(two.description)),
			description: asString(one.description_text) || stripHtml(asString(one.description)),
			registrations,
			approvalRequired
		};
	}
	// Mastodon/Pleroma: v2 `description` and v1 `short_description` are the
	// short blurb; v1 `description` is the longer one. Read-only here.
	return {
		title,
		shortDescription: stripHtml(asString(two.description) || asString(one.short_description)),
		description: stripHtml(asString(one.description)),
		registrations,
		approvalRequired
	};
}

export async function loadInstanceSettings(): Promise<InstanceSettings> {
	const family = adminFamilyOf(getAdminSNS());
	// Pleroma/Akkoma answer v1 only; Mastodon v2 is complete; GoToSocial needs both.
	let failure: unknown = null;
	const attempt = (path: string): Promise<unknown> =>
		adminFetch<unknown>(path).catch((e: unknown) => {
			failure ??= e;
			return null;
		});
	const v2 = family === 'pleroma' ? null : await attempt('/api/v2/instance');
	const v1 = family === 'mastodon' && v2 ? null : await attempt('/api/v1/instance');
	if (!v1 && !v2) throw failure instanceof Error ? failure : new Error('Could not load the instance.');
	return toInstanceSettings(family, v1, v2);
}

/** What `PATCH /api/v1/instance` takes on GoToSocial, the only family with an API for it. */
export function buildInstancePatch(patch: InstancePatch): Record<string, string> {
	const body: Record<string, string> = {};
	if (patch.title !== undefined) body.title = patch.title;
	if (patch.shortDescription !== undefined) body.short_description = patch.shortDescription;
	if (patch.description !== undefined) body.description = patch.description;
	return body;
}

export async function updateInstance(patch: InstancePatch): Promise<void> {
	const family = adminFamilyOf(getAdminSNS());
	if (!CAPABILITIES[family].canEditInstance) throw new Error('This server cannot change instance settings through its API.');
	await adminFetch('/api/v1/instance', { method: 'PATCH', body: JSON.stringify(buildInstancePatch(patch)) }, 'user');
}
