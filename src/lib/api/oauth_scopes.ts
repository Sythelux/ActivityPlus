/**
 * OAuth scope planning for app registration.
 *
 * Two-step consent (role-based), not admin-on-first-login:
 *
 * 1. **User login**: discover `scopes_supported` (RFC 8414), request
 *    `BASE_SCOPES ∩ supported` so a known-bad set never hits `POST /api/v1/apps`.
 *    Remaining 422 → `ScopeRejectedError` (login UI lists declined scopes).
 * 2. **Admin grant**: after login, if `account.role` is admin/mod and the
 *    token lacks admin scope, the waffle Admin entry starts a second
 *    registration/authorize with `FULL_SCOPES` (base + admin), then continues
 *    to `/admin`. Scope-422 → same error type with the attempted list.
 *
 * `scopes_supported` MAY omit values a server still accepts (RFC 8414), so
 * discovery is best-effort: user login sends the base∩supported set when that
 * is non-empty (avoids known-bad 422s), else full base; admin grant trims to
 * advertised admin scopes only when some admin value is listed.
 */
import { gateFetch, RateLimitedError } from './http';

/** Always required for login + timelines + compose. */
export const BASE_SCOPES = ['read', 'write', 'follow'] as const;

/** Optional, admin panel only; many third-party registrations reject these. */
export const ADMIN_SCOPES = ['admin:read', 'admin:write'] as const;

/** Second-step registration when the signed-in user has an admin role. */
export const FULL_SCOPES: readonly string[] = [...BASE_SCOPES, ...ADMIN_SCOPES];

export type OAuthRegisterMode = 'user' | 'admin';

/** Thrown when the server rejects app registration with a scope/validation 422. */
export class ScopeRejectedError extends Error {
	/** Scopes from the attempt the server refused. */
	readonly scopes: string[];
	/** RFC 8414 list when discovery succeeded (for diagnostics). */
	readonly supported: string[] | null;

	constructor(scopes: string[], options?: { cause?: unknown; supported?: string[] | null }) {
		super(`Server declined OAuth scopes: ${scopes.join(' ')}`);
		this.name = 'ScopeRejectedError';
		this.scopes = [...scopes];
		this.supported = options?.supported ?? null;
		if (options && 'cause' in options) this.cause = options.cause;
	}
}

interface AxiosLikeError {
	response?: { status?: number; data?: unknown };
	message?: string;
}

/**
 * True when the server rejected app registration because of the requested
 * scopes (HTTP 422 + scope/validation body). Other 422s (redirect_uri, etc.)
 * are not “server declined these scopes”.
 */
export function isScopeRejectionError(e: unknown): boolean {
	if (e instanceof ScopeRejectedError) return false;
	const err = e as AxiosLikeError | null;
	const status = err?.response?.status;
	const data = err?.response?.data;
	const text =
		typeof data === 'string'
			? data
			: data
				? JSON.stringify(data)
				: e instanceof Error
					? e.message
					: '';
	if (!text) return false;
	const mentionsScope = /scope/i.test(text);
	if (status === 422 && mentionsScope) return true;
	if (e instanceof Error && /\b422\b/.test(e.message) && mentionsScope) return true;
	return false;
}

/**
 * Scopes for one registration attempt: always the intersection with what the
 * server advertised (RFC 8414) when discovery succeeded, to avoid a 422.
 *
 * - `user` → base only; if discovery lists none of base, still send base
 *   (server MAY under-advertise: better one honest 422 than an empty set).
 * - `admin` → base + admin, trimmed to advertised values when any of that
 *   group is listed; if no admin scope is advertised, still send full
 *   (real answer is the 422 body → `ScopeRejectedError`).
 */
export function scopesForMode(mode: OAuthRegisterMode, supported: string[] | null): string[] {
	const allowed = supported ? new Set(supported) : null;

	if (mode === 'user') {
		const wanted = [...BASE_SCOPES];
		if (!allowed) return wanted;
		const filtered = wanted.filter((s) => allowed.has(s));
		// Discovery listed zero base scopes → under-advertise; send full base anyway.
		return filtered.length > 0 ? filtered : wanted;
	}

	// admin grant
	const wanted = [...FULL_SCOPES];
	if (!allowed) return wanted;
	// Keep every base scope even if missing from discovery; only trust the list
	// for dropping admin scopes when *some* admin value was advertised.
	const advertisedAdmin = ADMIN_SCOPES.filter((s) => allowed.has(s));
	if (advertisedAdmin.length === 0) {
		// No admin in discovery, still attempt full so under-advertising servers work.
		return wanted;
	}
	return [...BASE_SCOPES, ...advertisedAdmin];
}

/** True when a token scope string (space-separated) includes any admin scope. */
export function hasAdminOAuthScope(tokenScope: string | null | undefined): boolean {
	if (!tokenScope) return false;
	return tokenScope
		.split(/\s+/)
		.some((s) => s === 'admin' || s.startsWith('admin:'));
}

const supportedCache = new Map<string, { scopes: string[] | null; ts: number }>();
const SUPPORTED_TTL_MS = 24 * 60 * 60 * 1000;

function cacheGet(base: string): string[] | null | undefined {
	const hit = supportedCache.get(base);
	if (!hit) return undefined;
	if (Date.now() - hit.ts > SUPPORTED_TTL_MS) {
		supportedCache.delete(base);
		return undefined;
	}
	return hit.scopes;
}

/** Drop in-memory discovery cache (server switch / tests). */
export function clearSupportedScopesCache(): void {
	supportedCache.clear();
}

/**
 * Best-effort: ask the server which OAuth scopes it advertises (RFC 8414).
 * Returns `null` when missing/unreadable: callers treat that as “unknown”,
 * not “no scopes”.
 */
export async function fetchSupportedScopes(serverUri: string): Promise<string[] | null> {
	const base = serverUri.replace(/\/+$/, '');
	const cached = cacheGet(base);
	if (cached !== undefined) return cached;
	try {
		const res = await gateFetch(`${base}/.well-known/oauth-authorization-server`, {
			headers: { Accept: 'application/json' }
		});
		if (!res.ok) {
			supportedCache.set(base, { scopes: null, ts: Date.now() });
			return null;
		}
		const data = (await res.json()) as { scopes_supported?: unknown };
		if (!Array.isArray(data.scopes_supported)) {
			supportedCache.set(base, { scopes: null, ts: Date.now() });
			return null;
		}
		const scopes = data.scopes_supported.filter((s): s is string => typeof s === 'string');
		supportedCache.set(base, { scopes, ts: Date.now() });
		return scopes;
	} catch (err) {
		if (err instanceof RateLimitedError) return null;
		supportedCache.set(base, { scopes: null, ts: Date.now() });
		return null;
	}
}

/** Manual harness (no test runner yet, same pattern as detect.test.ts). */
export async function testOauthScopePlanning(): Promise<void> {
	clearSupportedScopesCache();

	const user = scopesForMode('user', null);
	if (user.join(' ') !== BASE_SCOPES.join(' ')) throw new Error('user login must be base only');
	const userKnown = scopesForMode('user', ['read', 'write', 'follow', 'admin:read']);
	if (userKnown.join(' ') !== BASE_SCOPES.join(' ')) throw new Error('user login ignores admin in discovery');
	// Pre-filter to advertised base scopes, avoids 422 when discovery works.
	const userTrimmed = scopesForMode('user', ['read', 'follow', 'push']);
	if (userTrimmed.join(' ') !== 'read follow') {
		throw new Error(`user should send only advertised base scopes, got ${userTrimmed.join(' ')}`);
	}
	const userEmpty = scopesForMode('user', ['push', 'profile']);
	if (userEmpty.join(' ') !== BASE_SCOPES.join(' ')) {
		throw new Error('no advertised base scopes → fall back to full base');
	}

	const adminUnknown = scopesForMode('admin', null);
	if (adminUnknown.join(' ') !== FULL_SCOPES.join(' ')) throw new Error('admin without discovery should request full');

	const adminPartial = scopesForMode('admin', ['read', 'write', 'follow', 'admin:read']);
	if (!adminPartial.includes('admin:read')) throw new Error('should keep advertised admin scope');
	if (adminPartial.includes('admin:write')) throw new Error('should drop unadvertised admin:write when some admin is listed');

	const adminNone = scopesForMode('admin', ['read', 'write', 'follow']);
	if (adminNone.join(' ') !== FULL_SCOPES.join(' ')) {
		throw new Error('no advertised admin → still attempt full (MAY under-advertise)');
	}

	if (!hasAdminOAuthScope('read write admin:read')) throw new Error('admin:read should count');
	if (!hasAdminOAuthScope('admin')) throw new Error('bare admin should count');
	if (hasAdminOAuthScope('read write follow')) throw new Error('base scopes are not admin');
	if (hasAdminOAuthScope(null)) throw new Error('null scope is not admin');

	const scope422 = Object.assign(new Error('Request failed with status code 422'), {
		response: {
			status: 422,
			data: { error: "Validation failed: Scopes doesn't match those configured on the server." }
		}
	});
	if (!isScopeRejectionError(scope422)) throw new Error('scope 422 should be recognized');

	const other422 = Object.assign(new Error('Request failed with status code 422'), {
		response: { status: 422, data: { error: 'Validation failed: Redirect URI is invalid.' } }
	});
	if (isScopeRejectionError(other422)) throw new Error('non-scope 422 must not be scope rejection');

	const rejected = new ScopeRejectedError([...BASE_SCOPES], { supported: ['read'] });
	if (rejected.scopes.join(' ') !== BASE_SCOPES.join(' ')) throw new Error('should keep scope list');
	if (!rejected.supported) throw new Error('should keep discovery list');

	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({
				ok: true,
				json: async () => ({ scopes_supported: ['read', 'write', 'follow'] })
			}) as Response;
		const scopes = await fetchSupportedScopes('https://scopes.example');
		if (!scopes || scopes.length !== 3) throw new Error('should parse scopes_supported');
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({ ok: false, status: 404 }) as Response;
		clearSupportedScopesCache();
		const missing = await fetchSupportedScopes('https://no-meta.example');
		if (missing !== null) throw new Error('missing endpoint should yield null');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
		clearSupportedScopesCache();
	}
}
