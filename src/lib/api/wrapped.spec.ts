import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/stores/auth', () => ({
	auth: {
		subscribe: (run: (v: unknown) => void) => {
			run({ mastodonServerUri: 'https://a.example/', accessToken: 'tok', currentUserAccount: { id: '1' } });
			return () => {};
		}
	}
}));

import { generate, getReport, markRead, parseAsyncRefresh } from './wrapped';

const report = {
	year: 2026,
	schema_version: 2,
	share_url: 'https://a.example/@me/wrapstodon/2026/abc',
	account_id: '1',
	data: {
		archetype: 'booster',
		time_series: [{ month: 12, statuses: 10, followers: 2 }],
		top_hashtags: [{ name: 'tag', count: 3 }],
		top_statuses: { by_reblogs: '9', by_replies: null, by_favourites: null }
	}
};

function json(body: unknown, init: ResponseInit = {}): Response {
	return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
	fetchMock = vi.fn();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('parseAsyncRefresh', () => {
	it('reads the retry interval from the header', () => {
		expect(parseAsyncRefresh('id="abc", retry=2')).toBe(2);
		expect(parseAsyncRefresh('id="abc", retry=5, result_count=3')).toBe(5);
	});
	it('yields null when absent, empty or without a usable retry', () => {
		expect(parseAsyncRefresh(null)).toBeNull();
		expect(parseAsyncRefresh('')).toBeNull();
		expect(parseAsyncRefresh('id="abc"')).toBeNull();
		expect(parseAsyncRefresh('id="abc", retry=0')).toBeNull();
		expect(parseAsyncRefresh('id="abc", retry=soon')).toBeNull();
	});
});

describe('getReport', () => {
	it('returns the report with its accounts and statuses, sending the bearer token', async () => {
		fetchMock.mockResolvedValue(json({ annual_reports: [report], accounts: [{ id: '1' }], statuses: [{ id: '9' }] }));
		const result = await getReport(2026);
		expect(fetchMock.mock.calls[0][0]).toBe('https://a.example/api/v1/annual_reports/2026');
		expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
		expect(result?.report.schema_version).toBe(2);
		expect(result?.accounts).toHaveLength(1);
		expect(result?.statuses).toHaveLength(1);
	});
	it('keeps a schema 1 report as schema 1', async () => {
		fetchMock.mockResolvedValue(json({ annual_reports: [{ ...report, schema_version: 1, data: { archetype: 'oracle' } }] }));
		expect((await getReport(2026))?.report.schema_version).toBe(1);
	});
	it('fails closed: 404, an unknown schema, an empty list, bad JSON and a thrown fetch all give null', async () => {
		fetchMock.mockResolvedValueOnce(new Response('', { status: 404 }));
		expect(await getReport(2026)).toBeNull();
		fetchMock.mockResolvedValueOnce(json({ annual_reports: [{ ...report, schema_version: 3 }] }));
		expect(await getReport(2026)).toBeNull();
		fetchMock.mockResolvedValueOnce(json({ annual_reports: [] }));
		expect(await getReport(2026)).toBeNull();
		fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 200 }));
		expect(await getReport(2026)).toBeNull();
		fetchMock.mockRejectedValueOnce(new Error('offline'));
		expect(await getReport(2026)).toBeNull();
	});
});

describe('generate', () => {
	it('is refused outside the season year without touching the network', async () => {
		expect(await generate(2025, 2026)).toEqual({ accepted: false, retry: null });
		expect(await generate(2026, null)).toEqual({ accepted: false, retry: null });
		expect(fetchMock).not.toHaveBeenCalled();
	});
	it('posts in season and reads the retry interval from Mastodon-Async-Refresh', async () => {
		fetchMock.mockResolvedValue(new Response(null, { status: 202, headers: { 'Mastodon-Async-Refresh': 'id="x", retry=4' } }));
		expect(await generate(2026, 2026)).toEqual({ accepted: true, retry: 4 });
		expect(fetchMock.mock.calls[0][0]).toBe('https://a.example/api/v1/annual_reports/2026/generate');
		expect(fetchMock.mock.calls[0][1].method).toBe('POST');
	});
	it('falls back to a default interval when the header is missing', async () => {
		fetchMock.mockResolvedValue(new Response(null, { status: 202 }));
		expect((await generate(2026, 2026)).retry).toBe(2);
	});
	it('does not call a silent 200 accepted, nor a failure', async () => {
		fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
		expect((await generate(2026, 2026)).accepted).toBe(false);
		fetchMock.mockRejectedValueOnce(new Error('offline'));
		expect((await generate(2026, 2026)).accepted).toBe(false);
	});
});

describe('markRead', () => {
	it('posts to the read endpoint and never throws', async () => {
		fetchMock.mockRejectedValue(new Error('offline'));
		expect(() => markRead(2026)).not.toThrow();
		await Promise.resolve();
		expect(fetchMock.mock.calls[0][0]).toBe('https://a.example/api/v1/annual_reports/2026/read');
		expect(fetchMock.mock.calls[0][1].method).toBe('POST');
	});
});
