/**
 * Discovery circuit breaker, issue #49 rate-limit bail-out.
 *
 * Explore/Hot used to treat every non-OK probe as "endpoint missing" and fall
 * through to synthesis (public + local timelines + rank context + …), so a
 * single 429 made the next load fire *more* requests at an already-throttled
 * server. This module pauses discovery network calls after a 429 (honouring
 * `Retry-After` when present) or a run of unexpected failures, and exposes a
 * store the Explore UI can use to show a partial/cached bail-out notice.
 *
 * During cooldown callers must serve cache only, never probe, never
 * synthesize, never fire timeline/trends requests from Explore. Persistence
 * is per-server in `localStorage` so a pause survives reloads and does not
 * leak across accounts on other hosts.
 */
import { writable, get } from 'svelte/store';
import { auth } from '$lib/stores/auth';

/** Default pause after a 429 with no usable `Retry-After` (ms). */
export const DEFAULT_COOLDOWN_MS = 60_000;
/** Upper bound so a bogus `Retry-After` cannot lock discovery out forever. */
export const MAX_COOLDOWN_MS = 10 * 60_000;
/** Consecutive unexpected failures (5xx / network) that trip the breaker. */
export const FAILURE_THRESHOLD = 4;
/** A failure older than this resets the consecutive-failure streak. */
export const FAILURE_WINDOW_MS = 30_000;

const STORAGE_PREFIX = 'activityplus.discoveryCooldown.v1';

/**
 * UI-facing cooldown signal: epoch ms when the pause ends, or `null` when
 * discovery may hit the network. Updated whenever the breaker trips/clears.
 */
export const discoveryCooldown = writable<number | null>(null);

/**
 * Server the in-memory `discoveryCooldown` slot belongs to (`''` when the
 * slot is null). Persistence is per-server in `localStorage`, but the store
 * is a single slot mirroring one server's pause, so `isDiscoveryPaused`
 * must only honour/clear it for that server, never for another host.
 */
let memoryServer = '';

interface CooldownEntry {
	server: string;
	until: number;
}

function normalizeServer(server?: string): string {
	const uri = server ?? get(auth).mastodonServerUri ?? '';
	return uri.replace(/\/+$/, '');
}

function storageKey(server: string): string {
	return `${STORAGE_PREFIX}:${server}`;
}

function readEntry(server: string): CooldownEntry | null {
	if (!server || typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(storageKey(server));
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CooldownEntry;
		if (!parsed || typeof parsed.until !== 'number') return null;
		return parsed;
	} catch {
		return null;
	}
}

function clearEntry(server: string): void {
	if (!server || typeof localStorage === 'undefined') return;
	try {
		localStorage.removeItem(storageKey(server));
	} catch {
		// storage blocked, nothing to clear
	}
}

let expireTimer: ReturnType<typeof setTimeout> | null = null;

/** Clear the in-memory store when the active server's cooldown lapses. */
function armExpiry(server: string, until: number): void {
	if (expireTimer) clearTimeout(expireTimer);
	const delay = Math.max(0, until - Date.now());
	expireTimer = setTimeout(
		() => {
			expireTimer = null;
			// Only clear the shared signal if this server's pause is still the
			// one we armed for (and has actually elapsed).
			const entry = readEntry(server);
			if (entry && Date.now() >= entry.until) clearEntry(server);
			if (get(discoveryCooldown) !== null && normalizeServer() === server) {
				memoryServer = '';
				discoveryCooldown.set(null);
			}
		},
		// setTimeout delays > ~24.8 days overflow, clamp for safety.
		Math.min(delay, 0x7fffffff)
	);
}

/** True while discovery network calls are paused for `server` (default: active). */
export function isDiscoveryPaused(server?: string): boolean {
	const key = normalizeServer(server);
	const entry = readEntry(key);
	if (!entry) {
		// No storage entry: never paused for this server, persistence failed
		// (quota / private mode) and only the in-memory signal remains, or the
		// entry was already cleared. Honour a still-future in-memory signal
		// for this server, otherwise a failed `setItem` turns the cooldown
		// into a no-op and the next check resumes hammering a 429-ing server.
		// Clear only once the in-memory deadline has passed.
		if (memoryServer !== '' && memoryServer === key) {
			const memory = get(discoveryCooldown);
			if (memory !== null && Date.now() < memory) return true;
			memoryServer = '';
			if (memory !== null) discoveryCooldown.set(null);
		}
		return false;
	}
	if (Date.now() >= entry.until) {
		clearEntry(key);
		if (!server || normalizeServer() === key) {
			memoryServer = '';
			discoveryCooldown.set(null);
		}
		return false;
	}
	// Sync the single-slot signal, but only for the active server: it is the
	// UI-facing mirror, and clobbering it with another host's pause would make
	// this check drop the active server's own cooldown.
	if (
		get(discoveryCooldown) !== entry.until &&
		(!server || normalizeServer() === key)
	) {
		memoryServer = key;
		discoveryCooldown.set(entry.until);
	}
	return true;
}

/**
 * Trip the breaker for `server` (default: active). Honours `retryAfterMs`
 * from `Retry-After`, otherwise applies the default cooldown. Extends an
 * existing pause when the new one ends later.
 */
export function noteRateLimited(retryAfterMs?: number, server?: string): void {
	const key = normalizeServer(server);
	if (!key) return;
	const base = Number.isFinite(retryAfterMs) && (retryAfterMs ?? 0) > 0 ? retryAfterMs! : DEFAULT_COOLDOWN_MS;
	const until = Date.now() + Math.min(base, MAX_COOLDOWN_MS);
	const existing = readEntry(key);
	// Never shorten an active pause (parallel 429s racing with different
	// Retry-Afters). When persistence failed only the in-memory signal
	// remains, it counts as the active pause too.
	const memoryUntil = memoryServer === key ? get(discoveryCooldown) : null;
	const currentUntil = Math.max(existing?.until ?? 0, memoryUntil ?? 0);
	if (currentUntil > until) {
		if (normalizeServer() === key) {
			memoryServer = key;
			if (get(discoveryCooldown) !== currentUntil) discoveryCooldown.set(currentUntil);
		}
		return;
	}
	const entry: CooldownEntry = { server: key, until };
	try {
		localStorage.setItem(storageKey(key), JSON.stringify(entry));
	} catch {
		// quota / private mode, in-memory signal below still applies for this session
	}
	resetFailures();
	if (normalizeServer() === key) {
		memoryServer = key;
		discoveryCooldown.set(until);
		armExpiry(key, until);
	}
}

/** Manually clear an active cooldown (unused by UI today; handy for tests). */
export function clearDiscoveryCooldown(server?: string): void {
	const key = normalizeServer(server);
	if (!key) return;
	clearEntry(key);
	resetFailures();
	if (!server || normalizeServer() === key || memoryServer === key) {
		memoryServer = '';
		discoveryCooldown.set(null);
	}
}

// --- consecutive-failure streak (5xx / network) ---

let failureServer = '';
let failureCount = 0;
let failureLastAt = 0;

export function resetFailures(): void {
	failureServer = '';
	failureCount = 0;
	failureLastAt = 0;
}

/** Record an unexpected failure; trips the breaker at the threshold. */
function noteFailure(server: string): void {
	const now = Date.now();
	if (failureServer !== server || now - failureLastAt > FAILURE_WINDOW_MS) {
		failureServer = server;
		failureCount = 0;
	}
	failureCount += 1;
	failureLastAt = now;
	if (failureCount >= FAILURE_THRESHOLD) {
		noteRateLimited(DEFAULT_COOLDOWN_MS, server);
	}
}

// --- error classification ---

interface AxiosLikeResponse {
	status?: number;
	headers?: Record<string, unknown> | { get?: (name: string) => unknown };
}

interface AxiosLikeError {
	response?: AxiosLikeResponse;
	status?: number;
}

function headerValue(headers: AxiosLikeResponse['headers'], name: string): string | null {
	if (!headers) return null;
	if (typeof headers.get === 'function') {
		const v = headers.get(name);
		if (v != null) return String(v);
	}
	const direct = (headers as Record<string, unknown>)[name];
	if (direct != null) return String(direct);
	const lower = (headers as Record<string, unknown>)[name.toLowerCase()];
	if (lower != null) return String(lower);
	return null;
}

/** HTTP status carried by a fetch/axios/megalodon error, or null. */
export function extractStatus(err: unknown): number | null {
	if (typeof err !== 'object' || err === null) return null;
	const e = err as AxiosLikeError;
	if (e.response && typeof e.response.status === 'number') return e.response.status;
	if (typeof e.status === 'number') return e.status;
	return null;
}

/** Parse a `Retry-After` header (delta-seconds or HTTP-date) into ms. */
export function parseRetryAfterMs(raw: string | null | undefined): number | undefined {
	if (!raw) return undefined;
	const seconds = Number(raw);
	if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
	const date = Date.parse(raw);
	if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
	return undefined;
}

function retryAfterFrom(err: unknown): number | undefined {
	if (typeof err !== 'object' || err === null) return undefined;
	const response = (err as AxiosLikeError).response;
	if (!response) return undefined;
	return parseRetryAfterMs(headerValue(response.headers, 'Retry-After'));
}

/** megalodon adapter gaps / bad args / cancels, expected, not server health. */
function isExpectedClientError(err: unknown): boolean {
	if (typeof err === 'object' && err !== null && 'name' in err) {
		const name = (err as { name?: unknown }).name;
		if (
			name === 'NotImplementedError' ||
			name === 'ArgumentError' ||
			name === 'RequestCanceledError' ||
			name === 'UnexpectedError'
		) {
			return true;
		}
	}
	const status = extractStatus(err);
	// 4xx other than 429 (404 endpoint missing, 401 auth, …) are degrade paths.
	return status !== null && status >= 400 && status < 500 && status !== 429;
}

/**
 * Feed an error from a discovery network call into the circuit breaker.
 * Returns `true` when the error means "rate limited, stop now" (a 429, or
 * the breaker already open); callers must bail without further requests.
 */
export function noteDiscoveryError(err: unknown, server?: string): boolean {
	const key = normalizeServer(server);
	if (isDiscoveryPaused(key)) return true;
	// Gate-shed (priority reserve / open breaker) is flow control, not server
	// failure, bail as limited WITHOUT feeding the failure streak, or low
	// budget would escalate into a full pause for everyone.
	if (typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'RateLimitedError') {
		return true;
	}
	if (extractStatus(err) === 429) {
		noteRateLimited(retryAfterFrom(err), key);
		return true;
	}
	if (isExpectedClientError(err)) return false;
	// Network failure / 5xx / unknown, count toward the failure threshold.
	if (key) noteFailure(key);
	return isDiscoveryPaused(key);
}

/** Reset the failure streak after a successful discovery response. */
export function noteDiscoveryOk(): void {
	resetFailures();
}
