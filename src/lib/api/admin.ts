import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { createClient } from './index';
import { getSNSSync, supportsAdmin, type SNSType } from './detect';
import { adminFlagKey, clearAdminFlagCache } from './adminFlagCache';
import { gateFetch, noteBudgetHeaders, type RequestPriority } from './http';

export { clearAdminFlagCache };

export type AdminRole = 'admin' | 'moderator' | 'user';

export interface AdminAccount {
	id: string;
	username: string;
	acct: string;
	display_name: string;
	avatar: string;
	locked: boolean;
	role?: AdminRole;
	suspended?: boolean | null;
}

export type AdminActionType = 'suspend' | 'unsuspend' | 'disable' | 'unsensitive' | 'sensitive';

export interface InstancePatch {
	title?: string;
	short_description?: string;
	description?: string;
	registrations?: boolean;
	approval_required?: boolean;
}

export interface FeatureToggles {
	registrations: boolean;
	approval_required: boolean;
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

async function adminFetch<T>(path: string, init: RequestInit = {}, priority: RequestPriority = 'view'): Promise<T> {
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
	if (res.status === 204) return undefined as T;
	return (await res.json()) as T;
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
		const client = createClient();
		const res = await client.verifyAccountCredentials();
		const admin = hasAdminRole(res.data as Entity.Account);
		// A successful verify is definitive either way, cache it.
		writeAdminFlag(admin);
		if (admin) return true;
	} catch (e) {
		// A throttled verify is unknown, not "not admin", don't cache.
		if (isRateLimitedError(e)) return false;
		// ignore transient failures (uncached `false` below, retried next mount)
	}
	return false;
}

export async function getInstanceInfo(): Promise<Entity.Instance> {
	const client = createClient();
	const res = await client.getInstance();
	return res.data;
}

export async function updateInstance(patch: InstancePatch): Promise<void> {
	// Mastodon expects nested `registrations.enabled`; Iceshrimp/Akkoma variants accept flat.
	// Build both shapes and try nested first, then flat fallback.
	const mastodonPatch: Record<string, unknown> = {};
	if (patch.title !== undefined) mastodonPatch.title = patch.title;
	if (patch.short_description !== undefined) mastodonPatch.short_description = patch.short_description;
	if (patch.description !== undefined) mastodonPatch.description = patch.description;
	if (patch.registrations !== undefined || patch.approval_required !== undefined) {
		const reg: Record<string, unknown> = {};
		if (patch.registrations !== undefined) reg.enabled = patch.registrations;
		if (patch.approval_required !== undefined) reg.approval_required = patch.approval_required;
		mastodonPatch.registrations = reg;
	}
	const flatPatch: Record<string, unknown> = { ...patch };

	try {
		await adminFetch('/api/v1/instance', { method: 'PATCH', body: JSON.stringify(mastodonPatch) });
		return;
	} catch {
		// fall through to admin endpoint with flat shape
	}
	try {
		await adminFetch('/api/v1/instance', { method: 'PATCH', body: JSON.stringify(flatPatch) });
		return;
	} catch {
		// final fallback: admin instance endpoint
		await adminFetch('/api/v1/admin/instance', { method: 'PATCH', body: JSON.stringify(mastodonPatch) });
	}
}

export async function listAdminAccounts(params: { q?: string; limit?: number } = {}): Promise<AdminAccount[]> {
	if (!adminSupported()) throw new Error('Admin panel is not supported on Pixelfed.');
	const qs = new URLSearchParams();
	if (params.q) qs.set('q', params.q);
	qs.set('limit', String(params.limit ?? 20));
	const data = await adminFetch<AdminAccount[]>(`/api/v1/admin/accounts?${qs.toString()}`);
	return data;
}

export async function getAdminAccount(id: string): Promise<AdminAccount> {
	return adminFetch<AdminAccount>(`/api/v1/admin/accounts/${encodeURIComponent(id)}`);
}

export async function performAdminAction(id: string, type: AdminActionType): Promise<void> {
	await adminFetch(`/api/v1/admin/accounts/${encodeURIComponent(id)}/action`, {
		method: 'POST',
		body: JSON.stringify({ type })
	});
}

export async function setAccountRole(id: string, role: AdminRole): Promise<void> {
	// Iceshrimp/Mastodon variants differ; try common endpoints
	try {
		await adminFetch(`/api/v1/admin/accounts/${encodeURIComponent(id)}`, {
			method: 'PUT',
			body: JSON.stringify({ role })
		});
		return;
	} catch {
		await adminFetch(`/api/v1/admin/accounts/${encodeURIComponent(id)}/role`, {
			method: 'POST',
			body: JSON.stringify({ role })
		});
	}
}

export async function toggleLocked(locked: boolean): Promise<Entity.Account> {
	const client = createClient();
	const res = await client.updateCredentials({ locked });
	return res.data as Entity.Account;
}

export async function getFeatureToggles(): Promise<FeatureToggles> {
	const info = await getInstanceInfo();
	const registrations = Boolean((info as unknown as { registrations?: { enabled?: boolean } }).registrations?.enabled ?? (info as unknown as { registrations?: boolean }).registrations ?? true);
	const approval_required = Boolean((info as unknown as { registrations?: { approval_required?: boolean } }).registrations?.approval_required ?? false);
	return { registrations, approval_required };
}

export async function setFeatureToggle(key: keyof FeatureToggles, value: boolean): Promise<void> {
	await updateInstance({ [key]: value } as InstancePatch);
}
