// Manual harness (vitest not yet wired per AGENTS.md). Exported for future runner.
import { isMobilizon, isMobilizonCached } from './events';

export async function testEventsMobilizonDetection(): Promise<void> {
	if (typeof localStorage !== 'undefined') localStorage.clear();
	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async (input: string | URL) => {
			const url = String(input);
			if (url.endsWith('/api/v2/instance')) {
				return { ok: true, json: async () => ({ software: { name: 'mobilizon' } }) } as Response;
			}
			return { ok: false, json: async () => ({}) } as Response;
		};
		const result = await isMobilizon('https://mobilizon.example');
		if (result !== true) throw new Error(`expected mobilizon true, got ${result}`);
		if (isMobilizonCached('https://mobilizon.example') !== true) throw new Error('mobilizon cache miss');

		// A Mastodon software name resolves to false (and is cached).
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({ ok: true, json: async () => ({ software: { name: 'mastodon' } }) }) as Response;
		if ((await isMobilizon('https://mastodon.example')) !== false) throw new Error('expected mastodon false');

		// Falling back to nodeinfo when the Mastodon API 404s.
		(globalThis as unknown as Record<string, unknown>).fetch = async (input: string | URL) => {
			const url = String(input);
			if (url.endsWith('/.well-known/nodeinfo')) {
				return {
					ok: true,
					json: async () => ({ links: [{ rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0', href: `${url.replace('/.well-known/nodeinfo', '')}/nodeinfo/2.0` }] })
				} as Response;
			}
			if (url.endsWith('/nodeinfo/2.0')) {
				return { ok: true, json: async () => ({ software: { name: 'mobilizon' } }) } as Response;
			}
			return { ok: false, json: async () => ({}) } as Response;
		};
		if ((await isMobilizon('https://nodeinfo.example')) !== true) throw new Error('expected nodeinfo fallback true');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
		if (typeof localStorage !== 'undefined') localStorage.clear();
	}
}
