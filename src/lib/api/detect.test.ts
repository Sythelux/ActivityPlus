// Manual harness (vitest not yet wired per AGENTS.md). Exported for future runner.
import { getCachedSNS, clearSNSCache, getSNSSync, supportsAdmin, detectSNS } from './detect';

export async function testDetectThinLayer(): Promise<void> {
	clearSNSCache();
	if (typeof localStorage !== 'undefined') localStorage.clear();
	if (getSNSSync('https://example.social') !== 'mastodon') throw new Error('default SNS should be mastodon');
	if (supportsAdmin('pixelfed') !== false) throw new Error('pixelfed admin should be false');
	if (supportsAdmin('gotosocial') !== true) throw new Error('gotosocial admin should be true');
	// heuristic via fetch mock
	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({ ok: true, json: async () => ({ version: '4.3.0 (compatible; GoToSocial 0.19.0)' }) }) as Response;
		const sns = await detectSNS('https://gts.example');
		if (sns !== 'gotosocial') throw new Error(`expected gotosocial got ${sns}`);
		if (getCachedSNS('https://gts.example') !== 'gotosocial') throw new Error('cache miss');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
		clearSNSCache();
	}
}
