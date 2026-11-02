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
	guardAppCall();
	try {
		const client = createClient();
		const res = await client.search(trimmed, {
			type: options.type,
			limit: options.limit ?? 20,
			resolve: Boolean(options.resolve),
			offset: options.offset
		});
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
