/**
 * General search through the home server (issue #76/#78).
 *
 * Until now the only use of the backend's search method was resolving one
 * status by URL (`resolveStatusByUrl`); there was no wrapper for a general
 * query. This is that wrapper: one call, gated like every other megalodon
 * caller (`guardAppCall` / `noteAppError`), returning the raw result types so
 * the search executor stays framework-free.
 *
 * Server variance is megalodon's job here, not ours: the adapters pick
 * `/api/v1/search` or `/api/v2/search` per detected software.
 *
 * A superseded run passes a signal in (issue #78): the request is never
 * started when it has already been cancelled, and a cancelled caller stops
 * waiting instead of queueing behind an answer nobody will show.
 */
import type { Entity } from 'megalodon';
import { createClient } from './index';
import { guardAppCall, noteAppError } from './http';

export interface FediverseSearchOptions {
	/** Ask for one type only; omit for every type in one request. */
	type?: 'accounts' | 'hashtags' | 'statuses';
	limit?: number;
	resolve?: boolean;
	offset?: number;
	/**
	 * Capability probes set this: a probe's rejection is the ANSWER (the server
	 * does not parse operators), not an application error, so it must not trip
	 * the breaker or surface as a failure.
	 */
	silent?: boolean;
	/**
	 * Cancels a superseded search (issue #78). An already-aborted signal sends
	 * nothing at all; one aborted mid-flight rejects with an `AbortError` named
	 * error instead of making the caller wait for an answer it will discard.
	 */
	signal?: AbortSignal;
}

/** The rejection a superseded search produces. Named so callers can ignore it. */
export function searchAbortedError(): Error {
	const error = new Error('The search was superseded.');
	error.name = 'AbortError';
	return error;
}

/** Settle `promise` early with an `AbortError` when `signal` aborts. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
	if (!signal) return promise;
	return new Promise<T>((resolve, reject) => {
		const onAbort = () => reject(searchAbortedError());
		signal.addEventListener('abort', onAbort, { once: true });
		promise.then(
			(value) => {
				signal.removeEventListener('abort', onAbort);
				resolve(value);
			},
			(error: unknown) => {
				signal.removeEventListener('abort', onAbort);
				reject(error);
			}
		);
	});
}

export interface FediverseSearchPage {
	accounts: Entity.Account[];
	statuses: Entity.Status[];
	hashtags: Entity.Tag[];
}

/**
 * Ask the home server. Throws whatever the client throws: callers decide
 * whether a failure is an error (the executor), an unsupported capability (the
 * probe) or free to ignore.
 */
export async function searchFediverse(
	query: string,
	options: FediverseSearchOptions = {}
): Promise<FediverseSearchPage> {
	const trimmed = query.trim();
	if (!trimmed) return { accounts: [], statuses: [], hashtags: [] };
	// Checked before the client is built: a query already superseded must not
	// spend a request at all.
	if (options.signal?.aborted) throw searchAbortedError();
	guardAppCall();
	try {
		const client = createClient();
		// megalodon exposes no per-request cancellation, so the HTTP call this
		// starts cannot be stopped once it is out. The signal still stops the
		// caller waiting on an answer it has already discarded, and the check
		// above stops a dead query from ever leaving.
		const res = await untilAborted(
			client.search(trimmed, {
				type: options.type,
				limit: options.limit ?? 20,
				resolve: Boolean(options.resolve),
				offset: options.offset
			}),
			options.signal
		);
		return {
			accounts: res.data.accounts ?? [],
			statuses: res.data.statuses ?? [],
			hashtags: res.data.hashtags ?? []
		};
	} catch (e) {
		if (!options.silent) noteAppError(e);
		throw e;
	}
}
