import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/stores/auth', () => ({
	auth: {
		subscribe: (run: (v: unknown) => void) => {
			run({ mastodonServerUri: 'https://a.example', accessToken: 'tok', currentUserAccount: { id: '1' } });
			return () => {};
		}
	}
}));

const data = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (k: string) => data.get(k) ?? null,
	setItem: (k: string, v: string) => void data.set(k, v),
	removeItem: (k: string) => void data.delete(k)
});

import { clearSeasonCache, getSeason, getSeasonYear, getWrappedState, SEASON_TTL_MS } from './season';

function json(body: unknown, init: ResponseInit = {}): Response {
	return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' }, ...init });
}

/** A fake server: `instance` answers v2/instance, `state` answers the state endpoint. */
function fakeServer(opts: { instance?: Response | Error; state?: Response | Error }) {
	const fn = vi.fn(async (input: string) => {
		const r = input.endsWith('/api/v2/instance') ? opts.instance : opts.state;
		if (r instanceof Error) throw r;
		return (r ?? new Response('', { status: 404 })).clone();
	});
	vi.stubGlobal('fetch', fn);
	return fn;
}

beforeEach(() => {
	data.clear();
	clearSeasonCache();
	vi.useRealTimers();
});
afterEach(() => vi.unstubAllGlobals());
// unstubAllGlobals removes localStorage too; restore it for the next test.
afterEach(() => {
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	});
});

describe('getSeasonYear', () => {
	it('reads the year from the instance document and caches it per server', async () => {
		const fn = fakeServer({ instance: json({ wrapstodon: 2026 }) });
		expect(await getSeasonYear()).toBe(2026);
		expect(await getSeasonYear()).toBe(2026);
		expect(fn).toHaveBeenCalledTimes(1);
		expect(data.has('activityWrappedSeason:https://a.example')).toBe(true);
	});
	it('treats null (and a missing field) as no season, and caches that too', async () => {
		const fn = fakeServer({ instance: json({ wrapstodon: null }) });
		expect(await getSeasonYear()).toBeNull();
		expect(await getSeasonYear()).toBeNull();
		expect(fn).toHaveBeenCalledTimes(1);
		clearSeasonCache();
		fakeServer({ instance: json({ version: '0.1' }) });
		expect(await getSeasonYear()).toBeNull();
	});
	it('re-reads after 24 hours', async () => {
		const fn = fakeServer({ instance: json({ wrapstodon: 2026 }) });
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-12-10T00:00:00Z'));
		await getSeasonYear();
		vi.setSystemTime(Date.now() + SEASON_TTL_MS + 1000);
		await getSeasonYear();
		expect(fn).toHaveBeenCalledTimes(2);
	});
	it('fails closed on errors and does not cache the failure', async () => {
		const fn = fakeServer({ instance: new Response('', { status: 500 }) });
		expect(await getSeasonYear()).toBeNull();
		fakeServer({ instance: new Error('offline') });
		expect(await getSeasonYear()).toBeNull();
		fakeServer({ instance: new Response('<html>', { status: 200 }) });
		expect(await getSeasonYear()).toBeNull();
		expect(data.size).toBe(0);
		expect(fn).toHaveBeenCalledTimes(1);
	});
});

describe('getWrappedState', () => {
	for (const state of ['eligible', 'available', 'ineligible'] as const) {
		it(`reads ${state}`, async () => {
			fakeServer({ state: json({ state }) });
			expect(await getWrappedState(2026)).toEqual({ state, retry: null });
		});
	}
	it('honours the poll interval while generating', async () => {
		fakeServer({ state: json({ state: 'generating' }, { headers: { 'Mastodon-Async-Refresh': 'id="x", retry=3' } }) });
		expect(await getWrappedState(2026)).toEqual({ state: 'generating', retry: 3 });
	});
	it('treats 404 (a server without the feature), unknown states and junk as nothing', async () => {
		fakeServer({ state: new Response('', { status: 404 }) });
		expect(await getWrappedState(2026)).toBeNull();
		fakeServer({ state: json({ state: 'dancing' }) });
		expect(await getWrappedState(2026)).toBeNull();
		fakeServer({ state: new Response('nope', { status: 200 }) });
		expect(await getWrappedState(2026)).toBeNull();
	});
});

describe('getSeason', () => {
	it('is null out of season, without asking for the state', async () => {
		const fn = fakeServer({ instance: json({ wrapstodon: null }), state: json({ state: 'eligible' }) });
		expect(await getSeason()).toBeNull();
		expect(fn).toHaveBeenCalledTimes(1);
	});
	it('returns the year and state in season', async () => {
		fakeServer({ instance: json({ wrapstodon: 2026 }), state: json({ state: 'eligible' }) });
		expect(await getSeason()).toEqual({ year: 2026, state: { state: 'eligible', retry: null } });
	});
	it('is null when the state endpoint 404s', async () => {
		fakeServer({ instance: json({ wrapstodon: 2026 }) });
		expect(await getSeason()).toBeNull();
	});
});
