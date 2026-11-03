/**
 * The profile loader shared by the box and the results page.
 *
 * Kept apart from `capabilities.ts` so the pure profile/probe rules stay
 * importable by tests without pulling the transport (and `megalodon`) in.
 */
import { getCachedSNS, detectSNS } from '$lib/api/detect';
import { buildProfile, detectFullText, fullTextCache } from './capabilities';
import type { SearchProfile } from './types';

export interface ProfileRequest {
	/** The home server, or '' when signed out. */
	serverUri: string;
	/** The access token, or '' when signed out. */
	accessToken: string;
	providers: {
		eventProviders: boolean;
		groupProviders: boolean;
		mapsProvider: boolean;
	};
}

/**
 * Detect what this server can answer. Never throws and never blocks: an
 * unknown server, a failed probe or no server at all all yield a usable,
 * optimistic-enough profile.
 */
export async function loadSearchProfile(request: ProfileRequest): Promise<SearchProfile> {
	const server = request.serverUri;
	const [software, fullText] = await Promise.all([
		server ? detectSNS(server).catch(() => 'mastodon') : Promise.resolve('mastodon'),
		server ? detectFullText(server, { loggedIn: Boolean(request.accessToken) }) : Promise.resolve(null)
	]);
	return buildProfile({
		software,
		fullText,
		loggedIn: Boolean(request.accessToken),
		...request.providers
	});
}

/**
 * The same profile, synchronously, from the caches `detectSNS` and the
 * full-text probe already keep. `null` when nothing is cached yet, which means
 * "detection has not run on this server": the caller searches optimistically
 * and refines when `loadSearchProfile` lands.
 *
 * A surface that pages (the results page) starts from this so that a warm
 * cache does not cost a second, capability-blind search on mount.
 */
export function cachedSearchProfile(request: ProfileRequest): SearchProfile | null {
	const server = request.serverUri;
	if (!server) return null;
	const software = getCachedSNS(server);
	if (!software) return null;
	return buildProfile({
		software,
		fullText: fullTextCache.read(server),
		loggedIn: Boolean(request.accessToken),
		...request.providers
	});
}

/** True when two profiles answer identically, so assigning one is a no-op. */
export function sameSearchProfile(a: SearchProfile | null, b: SearchProfile): boolean {
	return a !== null && JSON.stringify(a) === JSON.stringify(b);
}
