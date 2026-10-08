import { parseVideoProvider } from '$lib/api/gatherings';

/**
 * Deployment-level ("server admin") configuration, cascaded with the user's
 * own Settings.
 *
 * The admin values come from the container environment through the stateless
 * `GET /config.json` endpoint (`src/routes/config.json/+server.ts`) and are
 * read-only in the UI. Each list cascades with the user's own entries:
 *
 * - group providers are multi-value, so the admin's entries come first and are
 *   locked; the user's own additions follow (`cascadeAdminFirst`).
 * - video (Jitsi) and identity (Keyoxide) providers resolve to a single active
 *   entry ("first usable wins"), so the user's own pick comes first and the
 *   admin's is the fallback (`cascadeUserFirst`).
 */

/** Normalized admin configuration from the deployment environment. */
export interface AdminConfig {
	groupProviders: string[];
	videoProviders: string[];
	identityProviders: string[];
}

export const EMPTY_ADMIN_CONFIG: AdminConfig = {
	groupProviders: [],
	videoProviders: [],
	identityProviders: []
};

/** Normalize a group provider entry (bare domain or `@handle`), as Settings does. */
export function normalizeGroupProvider(entry: string): string {
	return entry.trim().replace(/^@/, '').toLowerCase();
}

/** Normalize a Keyoxide/identity provider entry to a bare host (strip scheme + path). */
export function normalizeIdentityProvider(entry: string): string {
	return entry
		.trim()
		.replace(/^https?:\/\//i, '')
		.replace(/\/.*$/, '')
		.toLowerCase();
}

/** Deduplicate a list, preserving first-seen order; drops empty strings. */
function dedupe(entries: readonly string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const entry of entries) {
		if (entry && !seen.has(entry)) {
			seen.add(entry);
			out.push(entry);
		}
	}
	return out;
}

function readStringArray(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function readGroupProviders(value: unknown): string[] {
	return dedupe(readStringArray(value).map(normalizeGroupProvider));
}

function readVideoProviders(value: unknown): string[] {
	return dedupe(
		readStringArray(value)
			.map((entry) => parseVideoProvider(entry))
			.filter((entry): entry is string => entry !== null)
	);
}

function readIdentityProviders(value: unknown): string[] {
	return dedupe(readStringArray(value).map(normalizeIdentityProvider));
}

/** Parse and normalize a raw `/config.json` payload; never throws. */
export function parseAdminConfig(raw: unknown): AdminConfig {
	if (!raw || typeof raw !== 'object') return { ...EMPTY_ADMIN_CONFIG };
	const data = raw as Record<string, unknown>;
	return {
		groupProviders: readGroupProviders(data.groupProviders),
		videoProviders: readVideoProviders(data.videoProviders),
		identityProviders: readIdentityProviders(data.identityProviders)
	};
}

/** Admin entries first (locked), then the user's own additions. Multi-value lists. */
export function cascadeAdminFirst(admin: readonly string[], user: readonly string[]): string[] {
	const locked = new Set(admin);
	return dedupe([...admin, ...user.filter((entry) => !locked.has(entry))]);
}

/** The user's own entries first, then the admin's as a fallback. Single-value picks. */
export function cascadeUserFirst(user: readonly string[], admin: readonly string[]): string[] {
	const own = new Set(user);
	return dedupe([...user, ...admin.filter((entry) => !own.has(entry))]);
}

/** The user's own entries, minus any the admin already set (read-only), for the UI. */
export function ownEntries(user: readonly string[], admin: readonly string[]): string[] {
	const locked = new Set(admin);
	return user.filter((entry) => !locked.has(entry));
}

export function effectiveGroupProviders(user: readonly string[], admin: readonly string[]): string[] {
	return cascadeAdminFirst(admin, user);
}

export function effectiveVideoProviders(user: readonly string[], admin: readonly string[]): string[] {
	return cascadeUserFirst(user, admin);
}

export function effectiveIdentityProviders(
	user: readonly string[],
	admin: readonly string[]
): string[] {
	return cascadeUserFirst(user, admin);
}
