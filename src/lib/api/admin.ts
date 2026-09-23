import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { createClient } from './index';
import { getSNSSync, supportsAdmin, type SNSType } from './detect';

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

async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
	const { base, token } = requireAuth();
	const res = await fetch(`${base}${path}`, {
		...init,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`,
			...(init.headers as Record<string, string> | undefined)
		}
	});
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

export async function isAdmin(): Promise<boolean> {
	if (!adminSupported()) return false;
	// Fast-path: cached account role (covers GoToSocial tokens without admin scope)
	try {
		const cached = get(auth).currentUserAccount;
		if (cached && hasAdminRole(cached)) return true;
	} catch {
		// ignore
	}
	// Probe admin-only endpoints, try Mastodon shape then GoToSocial shape
	const probes = ['/api/v1/admin/accounts?limit=1', '/api/v1/admin/accounts?limit=1&origin=local'];
	for (const p of probes) {
		try {
			await adminFetch<unknown>(p);
			return true;
		} catch (e) {
			const msg = e instanceof Error ? e.message : '';
			if (msg === 'insufficient_scope') {
				// token is admin on server but lacks scope, keep panel visible so UI can show re-login banner
				return true;
			}
			if (msg.includes('403') || msg.includes('401')) return false;
			// 404/422 on GoToSocial without admin scope, fall through to role check
			if (msg.includes('404') || msg.includes('422')) continue;
			// other transient errors, try next probe
			continue;
		}
	}
	try {
		const client = createClient();
		const res = await client.verifyAccountCredentials();
		if (hasAdminRole(res.data as Entity.Account)) return true;
	} catch {
		// ignore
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
