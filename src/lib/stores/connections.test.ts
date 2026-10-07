// Manual harness (vitest not yet wired per AGENTS.md). Exported for a future
// runner; naming matches the other `*.test.ts` files in this repo.
//
// Covers the shared "my following/followers" cache: TTL reuse, the durable
// cache surviving a reload (localStorage, no network), per-owner isolation,
// in-flight de-dup, and, the thing this module changed on top of a plain
// `getFollowing` call, that a real failure still REJECTS instead of being
// swallowed, so a caller like the list editor can still show its own error.
// `get(store)` reads are via `svelte/store`'s `get`, matching the module itself.
import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth, type OAuthState } from '$lib/stores/auth';
import { createConnectionCache } from './connections';

const SERVER = 'https://example.social';
const ACCOUNT_ID = 'user-1';
const OTHER_ACCOUNT_ID = 'user-2';
const PREFIX = 'activityplus.testConnections.v1:';
const KEY = `${PREFIX}${SERVER}:${ACCOUNT_ID}`;

function account(id: string): Entity.Account {
	return { id, acct: `${id}@example.social`, username: id } as unknown as Entity.Account;
}

/** Minimal localStorage over a Map, same stub shape as `groups-registry.test.ts`. */
function installStorage(): () => void {
	const map = new Map<string, string>();
	const host = globalThis as { localStorage?: Storage };
	const descriptor = Object.getOwnPropertyDescriptor(host, 'localStorage');
	const stub = {
		get length() {
			return map.size;
		},
		clear: () => map.clear(),
		getItem: (key: string) => map.get(key) ?? null,
		key: (index: number) => [...map.keys()][index] ?? null,
		removeItem: (key: string) => void map.delete(key),
		setItem: (key: string, value: string) => void map.set(key, value)
	} as unknown as Storage;
	Object.defineProperty(host, 'localStorage', { value: stub, configurable: true, writable: true });
	return () => {
		if (descriptor) Object.defineProperty(host, 'localStorage', descriptor);
		else delete host.localStorage;
	};
}

function signIn(accountId: string): void {
	auth.setState({
		clientId: '',
		clientSecret: '',
		accessToken: 'test-token',
		tokenScope: 'read',
		code: '',
		mastodonServerUri: SERVER,
		currentUserAccount: account(accountId)
	} satisfies OAuthState);
}

export async function testConnectionCacheTtlAndPersistence(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);
		const calls = { count: 0 };
		const cache = createConnectionCache(PREFIX, async () => {
			calls.count += 1;
			return [account('a'), account('b')];
		});

		const first = await cache.load();
		const callsAfterFirstLoad = calls.count;
		if (callsAfterFirstLoad !== 1) throw new Error(`first load must fetch, made ${callsAfterFirstLoad} calls`);
		if (first.length !== 2) throw new Error('the fetched page must be returned');
		if (get(cache).length !== 2) throw new Error('the store must hold the fetched page');

		const raw = localStorage.getItem(KEY);
		if (!raw) throw new Error(`load() must persist under ${KEY}`);
		const stored = JSON.parse(raw) as { at: number; accounts: Entity.Account[] };
		if (stored.accounts.length !== 2) throw new Error('the persisted page must match the fetch');

		// A second load within the TTL is served from cache, no second request.
		await cache.load();
		const callsAfterCachedLoad = calls.count;
		if (callsAfterCachedLoad !== 1) {
			throw new Error(`a fresh cache must not re-fetch, made ${callsAfterCachedLoad} calls`);
		}

		// `force` bypasses the TTL.
		await cache.load(true);
		const callsAfterForcedLoad = calls.count;
		if (callsAfterForcedLoad !== 2) {
			throw new Error(`force must re-fetch, made ${callsAfterForcedLoad} calls`);
		}
	} finally {
		restore();
	}
}

export async function testConnectionCacheHydratesFromStorage(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);
		localStorage.setItem(
			KEY,
			JSON.stringify({ at: Date.now(), accounts: [account('from-storage')] })
		);
		let calls = 0;
		const cache = createConnectionCache(PREFIX, async () => {
			calls += 1;
			return [account('fresh')];
		});

		// A fresh module instance must paint from the durable cache before
		// deciding whether a fetch is even needed, a reload inside the TTL
		// window must not pay for a request it already has the answer to.
		await cache.load();
		if (calls !== 0) throw new Error(`a fresh, unexpired cache entry must not be re-fetched, made ${calls} calls`);
		if (get(cache)[0]?.id !== 'from-storage') throw new Error('the hydrated page must be the stored one');
	} finally {
		restore();
	}
}

export async function testConnectionCacheOwnerIsolation(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);
		const cache = createConnectionCache(PREFIX, async () => [account('mine')]);
		await cache.load();
		if (get(cache).length !== 1) throw new Error('the first owner must see its own page');

		// Switching owners must not leak the previous owner's cached page.
		signIn(OTHER_ACCOUNT_ID);
		if (get(cache).length !== 0) {
			throw new Error('switching owners must reset the store, not keep the previous owner\'s page');
		}

		// Switching back and loading again reads that owner's own durable
		// entry, not a shared one, the owner switch clears the live store, but
		// the underlying localStorage write from its earlier `load()` is still
		// there to hydrate from.
		signIn(ACCOUNT_ID);
		await cache.load();
		if (get(cache)[0]?.id !== 'mine') {
			throw new Error('switching back must restore the original owner\'s own cached page');
		}
	} finally {
		restore();
	}
}

export async function testConnectionCacheDedupesInFlight(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);
		let calls = 0;
		let resolveFetch: (accounts: Entity.Account[]) => void = () => {};
		const cache = createConnectionCache(
			PREFIX,
			() =>
				new Promise((resolve) => {
					calls += 1;
					resolveFetch = resolve;
				})
		);

		const a = cache.load();
		const b = cache.load();
		resolveFetch([account('x')]);
		await Promise.all([a, b]);
		if (calls !== 1) throw new Error(`two concurrent loads must share one request, made ${calls} calls`);
	} finally {
		restore();
	}
}

export async function testConnectionCacheRejectsOnFailure(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);
		// Unlike `loadGroups`, this cache must NOT swallow a failure, a caller
		// such as the list editor still needs to show its own error, same as a
		// plain `getFollowing` call would have let it.
		const cache = createConnectionCache(PREFIX, async () => {
			throw new Error('503');
		});
		let threw = false;
		try {
			await cache.load();
		} catch {
			threw = true;
		}
		if (!threw) throw new Error('a failing fetch must reject load(), not resolve to an empty page');
		if (get(cache).length !== 0) throw new Error('a failed first load must not fabricate a store value');
	} finally {
		restore();
	}
}
