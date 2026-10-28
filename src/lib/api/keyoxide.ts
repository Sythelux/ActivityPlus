import { gateFetch } from './http';

/**
 * Keyoxide profile fetch. A Keyoxide profile is a signed identity
 * document whose claims point at accounts elsewhere (Mastodon, Matrix, XMPP,
 * Forgejo, DNS, ...); the instance checks each claim both ways. Spec:
 * https://spec.keyoxide.org/spec/2/.
 *
 * Rules:
 * - Only the instance configured in Settings is ever asked; it learns which
 *   profiles the user looks at, so there is no fallback to keyoxide.org.
 * - Only called for accounts whose own fields link a Keyoxide profile.
 * - The data is trusted only if a VERIFIED claim points back at this very
 *   account; otherwise anyone could link someone else's Keyoxide profile.
 * - Revoked personas are ignored; the primary persona is used.
 * - Cached per instance + id for an hour (verification is expensive).
 * - Persona avatars are never loaded (third-party tracking).
 */

/** A claim as Keyoxide's v2 profile API returns it (the parts we read). */
interface RawClaim {
	uri?: string;
	status?: number;
	matches?: { about?: { id?: string; name?: string }; profile?: { display?: string; uri?: string } }[];
}

interface RawPersona {
	name?: string | null;
	email?: string | null;
	description?: string | null;
	isRevoked?: boolean;
	claims?: RawClaim[];
}

export interface RawKeyoxideProfile {
	identifier?: string;
	primaryPersonaIndex?: number;
	personas?: RawPersona[];
}

export interface KeyoxideClaim {
	/** Service id, e.g. `mastodon`, `matrix`, `xmpp`, `forgejo`, `dns`. */
	serviceId: string;
	/** Human service name, e.g. "Mastodon". */
	serviceName: string;
	/** What to show, e.g. `@yarmo@fosstodon.org`. */
	display: string;
	/** Where the claim points. */
	uri: string;
	/** 2xx from the instance: the proof was found both ways. */
	verified: boolean;
}

export interface KeyoxideIdentity {
	identifier: string;
	name: string | null;
	email: string | null;
	description: string | null;
	claims: KeyoxideClaim[];
}

/** Claim statuses: 100 = not checked yet, 2xx = verified, anything else = not. */
function isVerifiedStatus(status: number | undefined): boolean {
	return typeof status === 'number' && status >= 200 && status < 300;
}

/** The host of a claim URI, for labelling a claim whose service is still a guess. */
function hostOf(uri: string): string {
	try {
		return new URL(uri).hostname || uri;
	} catch {
		return uri;
	}
}

function claimOf(raw: RawClaim): KeyoxideClaim | null {
	const match = raw.matches?.[0];
	const uri = raw.uri ?? match?.profile?.uri;
	if (!uri) return null;
	const verified = isVerifiedStatus(raw.status);
	// Before verification Keyoxide lists every service a URI could belong to
	// (a codeberg.org link matches Forgejo, Forem, GitLab, ...); its first
	// guess is often wrong, so an unresolved claim shows its host and URI.
	if (!verified && (raw.matches?.length ?? 0) > 1) {
		return { serviceId: 'unknown', serviceName: hostOf(uri), display: uri, uri, verified };
	}
	return {
		serviceId: match?.about?.id ?? 'unknown',
		serviceName: match?.about?.name ?? match?.about?.id ?? hostOf(uri),
		display: match?.profile?.display ?? uri,
		uri,
		verified
	};
}

/** Compare account URLs loosely: scheme, trailing slash and case don't matter. */
function sameAccountUrl(a: string, b: string): boolean {
	const norm = (u: string) => u.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
	return norm(a) === norm(b);
}

/**
 * Pick the primary, non-revoked persona and normalise it. With
 * `requireBacklink`, return null unless a verified claim points at
 * `accountUrl` (only possible on a verified fetch; an unverified first pass
 * passes `false` and is shown as unverified).
 */
export function normalizeKeyoxideProfile(
	raw: RawKeyoxideProfile,
	accountUrl: string,
	requireBacklink: boolean
): KeyoxideIdentity | null {
	const personas = raw.personas ?? [];
	const primary = personas[raw.primaryPersonaIndex ?? 0];
	const persona = primary && !primary.isRevoked ? primary : personas.find((p) => !p.isRevoked);
	if (!persona) return null;
	const claims = (persona.claims ?? []).map(claimOf).filter((c): c is KeyoxideClaim => c !== null);
	if (requireBacklink && !claims.some((c) => c.verified && sameAccountUrl(c.uri, accountUrl))) {
		return null;
	}
	return {
		identifier: raw.identifier ?? '',
		name: persona.name?.trim() || null,
		email: persona.email?.trim() || null,
		description: persona.description?.trim() || null,
		// The account being viewed is implied; listing it again adds nothing.
		claims: claims.filter((c) => !sameAccountUrl(c.uri, accountUrl))
	};
}

/** Contact-type claims (addresses you can write to), shown on the Contact card. */
export function contactClaims(identity: KeyoxideIdentity): KeyoxideClaim[] {
	return identity.claims.filter((c) => c.serviceId === 'matrix' || c.serviceId === 'xmpp');
}

const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_PREFIX = 'keyoxide:';

function readCache(key: string): RawKeyoxideProfile | null {
	try {
		const hit = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + key) ?? 'null') as {
			at: number;
			data: RawKeyoxideProfile;
		} | null;
		return hit && Date.now() - hit.at < CACHE_TTL_MS ? hit.data : null;
	} catch {
		return null;
	}
}

function writeCache(key: string, data: RawKeyoxideProfile): void {
	try {
		sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), data }));
	} catch {
		// storage full or blocked: the next visit fetches again
	}
}

/**
 * Fetch a Keyoxide profile from the configured instance. `verify: false` is
 * fast (claims unchecked, status 100); `verify: true` makes the instance
 * check every claim and can take seconds. Only verified results are cached.
 * Returns null on any failure.
 */
export async function fetchKeyoxideProfile(
	instance: string,
	id: string,
	{ verify }: { verify: boolean }
): Promise<RawKeyoxideProfile | null> {
	const key = `${instance}:${id}`;
	const cached = readCache(key);
	if (cached) return cached;
	const url = `https://${instance}/api/3/profile/fetch?query=${encodeURIComponent(id)}&doVerification=${verify}`;
	try {
		const res = await gateFetch(url, { priority: 'background', headers: { Accept: 'application/json' } });
		if (!res.ok) return null;
		const data = (await res.json()) as RawKeyoxideProfile;
		if (verify) writeCache(key, data);
		return data;
	} catch {
		return null;
	}
}
