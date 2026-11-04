/**
 * Batched account resolution.
 *
 * The muted-accounts view used to resolve each id with its own `getAccount()`
 * call, so opening Settings with 40 muted people fired 40 requests. Mastodon
 * answers `GET /api/v1/accounts?id[]=…` with the account records, so the
 * batched path is one request per 40 ids. What is pinned here is the shape the
 * settings page relies on: order follows the ids asked for, duplicates are
 * asked for once, unknown ids come back `null` (the row then renders the id it
 * already has), and nothing fans out while the batch works.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auth } from '$lib/stores/auth';
import { getAccounts } from './index';

afterEach(() => {
	vi.unstubAllGlobals();
});

/** A mastodon-shaped Account record, only the fields this test reads. */
function account(id: string) {
	return { id, acct: `user${id}`, username: `user${id}`, display_name: `User ${id}` };
}

function stubAccounts(known: string[]) {
	const fetchMock = vi.fn(async (input: string) => {
		const url = new URL(input);
		const wanted = url.searchParams.getAll('id[]');
		// Mastodon drops ids it cannot see rather than erroring.
		const records = wanted.filter((id) => known.includes(id)).map(account);
		return new Response(JSON.stringify(records), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	});
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

/** The ids asked for, in request order, one array per request. */
function requestedIds(fetchMock: ReturnType<typeof vi.fn>): string[][] {
	return fetchMock.mock.calls.map((call) => {
		const url = new URL(call[0] as string);
		return url.searchParams.getAll('id[]');
	});
}

describe('getAccounts', () => {
	it('asks for every id in one request', () => {
		return (async () => {
			auth.setToken('test-token');
			const fetchMock = stubAccounts(['1', '2', '3']);
			const result = await getAccounts(['1', '2', '3']);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(requestedIds(fetchMock)).toEqual([['1', '2', '3']]);
			expect(result.map((a) => a?.id)).toEqual(['1', '2', '3']);
		})();
	});

	it('keeps the caller order, duplicates included, and asks for an id once', async () => {
		auth.setToken('test-token');
		const fetchMock = stubAccounts(['1', '2']);
		const result = await getAccounts(['2', '1', '2']);
		expect(requestedIds(fetchMock)).toEqual([['2', '1']]);
		// Order follows the ids asked for, not the server's answer order, and the
		// caller can zip the result against its own list.
		expect(result.map((a) => a?.id)).toEqual(['2', '1', '2']);
	});

	it('returns null for an id the server did not resolve', async () => {
		auth.setToken('test-token');
		stubAccounts(['1']);
		const result = await getAccounts(['1', 'gone']);
		expect(result.map((a) => a?.id ?? null)).toEqual(['1', null]);
	});

	it('chunks a long list instead of sending one unbounded request', async () => {
		auth.setToken('test-token');
		const ids = Array.from({ length: 41 }, (_, i) => String(i + 1));
		const fetchMock = stubAccounts(ids);
		const result = await getAccounts(ids);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(requestedIds(fetchMock).map((chunk) => chunk.length)).toEqual([40, 1]);
		expect(result.map((a) => a?.id)).toEqual(ids);
	});

	it('sends nothing for an empty list', async () => {
		auth.setToken('test-token');
		const fetchMock = stubAccounts([]);
		expect(await getAccounts([])).toEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
