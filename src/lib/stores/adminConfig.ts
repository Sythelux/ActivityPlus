import { writable } from 'svelte/store';
import { EMPTY_ADMIN_CONFIG, parseAdminConfig, type AdminConfig } from '$lib/config';

/**
 * Deployment-level ("server admin") configuration, fetched once from the
 * stateless `GET /config.json` endpoint that reads the container environment.
 * Empty until it loads, and stays empty on any failure: admin values enhance
 * the app, they are never required, so a missing endpoint (e.g. plain static
 * hosting) must not break it.
 */
export const adminConfig = writable<AdminConfig>({ ...EMPTY_ADMIN_CONFIG });

let requested = false;

/** Fetch the admin config once; safe to call repeatedly, failures are silent. */
export async function loadAdminConfig(): Promise<void> {
	if (typeof fetch === 'undefined' || requested) return;
	requested = true;
	try {
		const res = await fetch('/config.json', { cache: 'no-store' });
		if (!res.ok) return;
		adminConfig.set(parseAdminConfig(await res.json()));
	} catch {
		// Leave the empty config; the user's own Settings still work as before.
	}
}
