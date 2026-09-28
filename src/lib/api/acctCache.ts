/**
 * getAccountByAcct cache (request-budget Fix 8).
 *
 * Leaf module, no imports, so `stores/auth.ts` can clear it on logout
 * without a circular import (`api/index.ts` already imports the store).
 * Keys are `server:acct` (lowercased); failures are never cached.
 */
import type { Entity } from 'megalodon';

export const ACCT_CACHE_TTL_MS = 10 * 60_000;

const acctCache = new Map<string, { at: number; account: Entity.Account }>();

export function acctCacheKey(server: string, acct: string): string {
	return `${server.replace(/\/+$/, '')}:${acct.toLowerCase()}`;
}

export function readAcctCache(server: string, acct: string): Entity.Account | null {
	const key = acctCacheKey(server, acct);
	const hit = acctCache.get(key);
	if (!hit || Date.now() - hit.at > ACCT_CACHE_TTL_MS) {
		if (hit) acctCache.delete(key);
		return null;
	}
	return hit.account;
}

export function writeAcctCache(server: string, acct: string, account: Entity.Account): void {
	acctCache.set(acctCacheKey(server, acct), { at: Date.now(), account });
}

/** Drop the acct cache (logout / account switch). */
export function clearAcctCache(): void {
	acctCache.clear();
}
