/**
 * App-wide HTTP gate (request-budget Fix 3).
 *
 * Two things share this file, and together they are the whole story of how
 * the app talks to a server:
 *
 * 1. Every raw `fetch` goes through `gateFetch()` below: the discovery probes,
 *    `admin#adminFetch`, `groups`, `events`, `detect`, the profile/settings
 *    PATCH helpers. That buys:
 *    - `X-RateLimit-Remaining / -Reset` (GTS sends no `Retry-After`) tracked
 *      per server and exposed as `requestBudget` for UI/dev visibility,
 *    - a 429 trips the shared breaker (same storage as `rateLimit`, so
 *      `discoveryCooldown` stays a view of it) until `Reset`/`Retry-After`,
 *    - while open, requests fail fast with `RateLimitedError`: no network,
 *    - at most 4 requests in flight per server (FIFO queue); identical
 *      in-flight GETs share one promise (dedupe),
 *    - `background` work dropped when the budget runs below its reserve;
 *      `user` actions always go through while budget lasts.
 * 2. Every megalodon call goes through `appCall()` in `./index`: the breaker
 *    is checked before the request and a rejection is fed back into it
 *    (`noteAppError`, which is the only way a megalodon 429 becomes visible,
 *    the status hides inside the error).
 *
 * Both are enforced, not documented: `src/lib/api/http.spec.ts` scans the
 * source and fails when a builder reaches for `createClient()` or a raw
 * `fetch()` outside the sanctioned factories.
 *
 * No new dependencies: native `fetch` only. This layer knows nothing about
 * statuses: only requests and the budget.
 *
 * Known residual: megalodon traffic still gets breaker-guard + 429-tripping
 * only, no queue, no dedupe, no shed, until an axios instance is injected into
 * megalodon's `generator()`. Fix 1 (no per-card mount fan-out) shrinks the
 * count; the burst itself is still unbounded.
 */
import { writable, get } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import {
	isDiscoveryPaused,
	noteRateLimited,
	parseRetryAfterMs,
	extractStatus
} from './rateLimit';

export { isDiscoveryPaused as isAppPaused };

/** Request priority: user clicks/posts > visible page > background prefetch. */
export type RequestPriority = 'user' | 'view' | 'background';

/** Thrown without touching the network while the breaker is open. */
export class RateLimitedError extends Error {
	constructor(message = 'Rate limited, try again shortly.') {
		super(message);
		this.name = 'RateLimitedError';
	}
}

export interface BudgetSnapshot {
	server: string;
	limit: number | null;
	remaining: number | null;
	resetAt: number | null;
	paused: boolean;
}

/** UI/dev-visible budget per server (updated on every gated response). */
export const requestBudget = writable<BudgetSnapshot | null>(null);

/** Fraction of the limit kept for `user`/`view` while `background` is shed. */
const BACKGROUND_RESERVE_FRACTION = 0.15;
/** Absolute floor for the reserve on small-limit servers. */
const BACKGROUND_RESERVE_MIN = 10;
/** Max concurrent gated requests per server. */
const MAX_INFLIGHT_PER_SERVER = 4;

const budgetByServer = new Map<string, { limit: number | null; remaining: number | null; resetAt: number | null }>();
const inflightCount = new Map<string, number>();
const inflightGet = new Map<string, Promise<Response>>();

function normalizeServer(server?: string): string {
	const uri = server ?? get(auth).mastodonServerUri ?? '';
	return uri.replace(/\/+$/, '');
}

/** Derive the budget server from the request URL (pre-login probes have no auth state). */
function serverForRequest(input: string, fallback?: string): string {
	if (fallback) return fallback.replace(/\/+$/, '');
	try {
		return new URL(input).origin;
	} catch {
		return normalizeServer(undefined);
	}
}

function header(res: Response, name: string): string | null {
	try {
		const v = res.headers.get(name) ?? res.headers.get(name.toLowerCase());
		return v;
	} catch {
		return null;
	}
}

/** Record the server's budget headers; trip the breaker on a 429. */
export function noteBudgetHeaders(res: Response, server?: string): void {
	const key = normalizeServer(server);
	if (!key) return;
	const limitRaw = header(res, 'X-RateLimit-Limit');
	const remainingRaw = header(res, 'X-RateLimit-Remaining');
	const resetRaw = header(res, 'X-RateLimit-Reset');
	const limit = limitRaw !== null && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : null;
	const remaining =
		remainingRaw !== null && Number.isFinite(Number(remainingRaw)) ? Number(remainingRaw) : null;
	let resetAt: number | null = null;
	if (resetRaw !== null) {
		const asNum = Number(resetRaw);
		if (Number.isFinite(asNum)) {
			// GTS sends epoch seconds; some servers send delta-seconds.
			resetAt = asNum > 1e12 ? asNum : asNum > 1e9 ? asNum * 1000 : Date.now() + asNum * 1000;
		} else {
			const parsed = Date.parse(resetRaw);
			if (!Number.isNaN(parsed)) resetAt = parsed;
		}
	}
	const prev = budgetByServer.get(key) ?? { limit: null, remaining: null, resetAt: null };
	budgetByServer.set(key, {
		limit: limit ?? prev.limit,
		remaining: remaining ?? prev.remaining,
		resetAt: resetAt ?? prev.resetAt
	});
	if (res.status === 429) {
		const retryAfter = parseRetryAfterMs(header(res, 'Retry-After') ?? undefined);
		const resetIn = resetAt !== null ? Math.max(0, resetAt - Date.now()) : undefined;
		noteRateLimited(retryAfter ?? resetIn, key);
	}
	if (typeof window !== 'undefined' && import.meta.env?.DEV) {
		const b = budgetByServer.get(key);
		requestBudget.set({
			server: key,
			limit: b?.limit ?? null,
			remaining: b?.remaining ?? null,
			resetAt: b?.resetAt ?? null,
			paused: isDiscoveryPaused(key)
		});
	}
}

/** True when `background` work must be shed for `server`. */
export function isBackgroundShed(server?: string): boolean {
	const key = normalizeServer(server);
	const b = budgetByServer.get(key);
	if (!b || b.remaining === null) return false;
	const reserve =
		b.limit !== null
			? Math.max(BACKGROUND_RESERVE_MIN, Math.ceil(b.limit * BACKGROUND_RESERVE_FRACTION))
			: BACKGROUND_RESERVE_MIN;
	return b.remaining <= reserve;
}

/** Per-server FIFO queues, a capped host must never block a free one. */
const queues = new Map<string, Array<() => void>>();

function queueFor(server: string): Array<() => void> {
	let q = queues.get(server);
	if (!q) {
		q = [];
		queues.set(server, q);
	}
	return q;
}

function pump(server: string): void {
	const count = inflightCount.get(server) ?? 0;
	if (count >= MAX_INFLIGHT_PER_SERVER) return;
	const next = queueFor(server).shift();
	if (!next) {
		if (queueFor(server).length === 0) queues.delete(server);
		return;
	}
	inflightCount.set(server, count + 1);
	next();
}

function release(server: string): void {
	inflightCount.set(server, Math.max(0, (inflightCount.get(server) ?? 1) - 1));
	pump(server);
}

export interface GateFetchOptions extends Omit<RequestInit, 'priority'> {
	priority?: RequestPriority;
	server?: string;
}

/**
 * Gated `fetch`: breaker → priority shed → concurrency queue → GET dedupe.
 * Rejects with `RateLimitedError` without touching the network while paused
 * or when background budget is shed. Records budget headers on every response
 * (including the 429 that trips the breaker).
 */
export function gateFetch(input: string, opts: GateFetchOptions = {}): Promise<Response> {
	const { priority = 'view', server: serverOpt, ...init } = opts;
	const key = serverOpt ? normalizeServer(serverOpt) : serverForRequest(input);
	if (isDiscoveryPaused(key)) return Promise.reject(new RateLimitedError());
	if (priority === 'background' && isBackgroundShed(key)) {
		return Promise.reject(new RateLimitedError('Budget reserve, background work shed.'));
	}
	const method = (init.method ?? 'GET').toUpperCase();
	const dedupeKey = method === 'GET' ? `${method}:${key}:${input}` : null;
	if (dedupeKey) {
		const shared = inflightGet.get(dedupeKey);
		if (shared) return shared;
	}
	const promise = new Promise<Response>((resolve, reject) => {
		queueFor(key).push(() => {
			fetch(input, init).then(
				(res) => {
					noteBudgetHeaders(res, key);
					release(key);
					if (dedupeKey) inflightGet.delete(dedupeKey);
					resolve(res);
				},
				(err) => {
					release(key);
					if (dedupeKey) inflightGet.delete(dedupeKey);
					reject(err);
				}
			);
		});
		pump(key);
	});
	if (dedupeKey) {
		inflightGet.set(dedupeKey, promise);
		// An unobserved rejection must not poison the dedupe slot or crash.
		promise.catch(() => {
			if (inflightGet.get(dedupeKey) === promise) inflightGet.delete(dedupeKey);
		});
	}
	return promise;
}

/**
 * Guard for megalodon callers (timeline/context/account): fail fast while the
 * breaker is open instead of firing one more request at a throttled server.
 * Call `noteAppError(err, server)` in the catch to trip the breaker on 429s
 * megalodon surfaces as rejected promises (status hidden from us otherwise).
 */
export function guardAppCall(server?: string): void {
	if (isDiscoveryPaused(server)) throw new RateLimitedError();
}

/** Feed a megalodon/fetch error into the shared breaker. Returns true when limited. */
export function noteAppError(err: unknown, server?: string): boolean {
	const status = extractStatus(err);
	if (status === 429) {
		noteRateLimited(undefined, server ? normalizeServer(server) : undefined);
		return true;
	}
	return isDiscoveryPaused(server);
}
