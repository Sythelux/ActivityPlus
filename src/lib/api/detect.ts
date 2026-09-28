import { detector } from 'megalodon';
import { gateFetch, noteBudgetHeaders } from './http';

export type SNSType = 'mastodon' | 'pleroma' | 'friendica' | 'firefish' | 'gotosocial' | 'pixelfed';

const CACHE_KEY = 'detectedSNS';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
	sns: SNSType;
	serverUri: string;
	ts: number;
}

let memory: CacheEntry | null = null;

function loadCache(): CacheEntry | null {
	if (memory) return memory;
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(CACHE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CacheEntry;
		if (Date.now() - parsed.ts > CACHE_TTL_MS) {
			localStorage.removeItem(CACHE_KEY);
			return null;
		}
		memory = parsed;
		return parsed;
	} catch {
		return null;
	}
}

function saveCache(entry: CacheEntry): void {
	memory = entry;
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
	} catch {
		// ignore quota
	}
}

export function getCachedSNS(serverUri?: string): SNSType | null {
	const c = loadCache();
	if (!c) return null;
	if (serverUri && c.serverUri !== serverUri.replace(/\/+$/, '')) return null;
	return c.sns;
}

export function clearSNSCache(): void {
	memory = null;
	if (typeof localStorage !== 'undefined') localStorage.removeItem(CACHE_KEY);
}

function guessFromVersionString(version: string): SNSType | null {
	const v = version.toLowerCase();
	if (v.includes('pixelfed')) return 'pixelfed';
	if (v.includes('gotosocial')) return 'gotosocial';
	if (v.includes('pleroma') || v.includes('akkoma')) return 'pleroma';
	if (v.includes('firefish') || v.includes('iceshrimp') || v.includes('calckey') || v.includes('foundkey')) return 'firefish';
	if (v.includes('friendica')) return 'friendica';
	return null;
}

export async function detectSNS(serverUri: string): Promise<SNSType> {
	const base = serverUri.replace(/\/+$/, '');
	const cached = getCachedSNS(base);
	if (cached) return cached;
	try {
		const res = await gateFetch(`${base}/api/v1/instance`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		noteBudgetHeaders(res);
		if (res.ok) {
			const data = (await res.json()) as { version?: string };
			const guessed = data.version ? guessFromVersionString(data.version) : null;
			if (guessed) {
				saveCache({ sns: guessed, serverUri: base, ts: Date.now() });
				return guessed;
			}
		}
	} catch {
		// fall through
	}
	try {
		const sns = (await detector(base)) as SNSType;
		saveCache({ sns, serverUri: base, ts: Date.now() });
		return sns;
	} catch {
		const fallback: SNSType = 'mastodon';
		saveCache({ sns: fallback, serverUri: base, ts: Date.now() });
		return fallback;
	}
}

export function getSNSSync(serverUri: string): SNSType {
	return getCachedSNS(serverUri) ?? 'mastodon';
}

export function isGoToSocial(sns: SNSType): boolean {
	return sns === 'gotosocial';
}

export function isPixelfed(sns: SNSType): boolean {
	return sns === 'pixelfed';
}

export function supportsAdmin(sns: SNSType): boolean {
	return sns !== 'pixelfed';
}
