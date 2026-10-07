import type { Entity } from 'megalodon';

/**
 * Keyoxide identity links. People prove ownership of their Mastodon account
 * by linking their Keyoxide profile in a profile field. A Keyoxide profile
 * is addressed by an OpenPGP fingerprint, an ASP id (`aspe:domain:ID`) or a
 * WKD/HKP email; the same id opens on any Keyoxide instance, so we re-point
 * it to the instance configured in Settings, which runs the verification.
 */
const FINGERPRINT = /^[0-9a-f]{40}$/i;
const ASPE = /^aspe:[a-z0-9.-]+:[a-z0-9]+$/i;
const EMAIL = /^[^@\s/]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function isKeyoxideId(value: string): boolean {
	return FINGERPRINT.test(value) || ASPE.test(value) || EMAIL.test(value);
}

/** Pull a Keyoxide id out of one field's (HTML) value, or null. */
export function keyoxideIdFromValue(value: string): string | null {
	const hrefs = [...value.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
	const text = value.replace(/<[^>]*>/g, ' ');
	const candidates = [...hrefs, ...text.split(/\s+/)].filter(Boolean);
	for (const candidate of candidates) {
		let url: URL;
		try {
			url = new URL(candidate);
		} catch {
			continue;
		}
		if (!/keyoxide/i.test(url.hostname)) continue;
		const path = decodeURIComponent(url.pathname)
			.replace(/^\/+|\/+$/g, '')
			.replace(/^(hkp|wkd)\//i, '');
		if (isKeyoxideId(path)) return path;
	}
	return null;
}

/** The first Keyoxide id among a profile's fields, or null. */
export function findKeyoxideId(fields: readonly Entity.Field[] | undefined): string | null {
	for (const field of fields ?? []) {
		const id = keyoxideIdFromValue(field.value);
		if (id) return id;
	}
	return null;
}

/** Profile URL on the configured instance, or null when not set up. */
export function keyoxideProfileUrl(
	providers: readonly string[],
	fields: readonly Entity.Field[] | undefined
): string | null {
	const instance = providers[0];
	const id = findKeyoxideId(fields);
	return instance && id ? `https://${instance}/${encodeURIComponent(id)}` : null;
}
