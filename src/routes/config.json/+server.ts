import { json, type RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/public';

/**
 * Deployment configuration for the client. Reads the admin-set
 * `PUBLIC_ACTIVITYPLUS_*` environment variables (comma-separated lists) and
 * returns them as JSON, so the client can cascade them with the user's own
 * Settings. Stateless: no user data, no cookies: safe to run without a
 * consent banner.
 */
function readList(name: string): string[] {
	let raw: string | undefined;
	try {
		raw = env[name as keyof typeof env];
	} catch {
		// `$env/dynamic/public` throws when the variable is not defined.
		return [];
	}
	if (!raw) return [];
	return raw
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);
}

export const GET: RequestHandler = () =>
	json(
		{
			groupProviders: readList('PUBLIC_ACTIVITYPLUS_GROUP_PROVIDERS'),
			videoProviders: readList('PUBLIC_ACTIVITYPLUS_VIDEO_PROVIDERS'),
			identityProviders: readList('PUBLIC_ACTIVITYPLUS_IDENTITY_PROVIDERS')
		},
		// Config only changes when the container restarts; don't let a stale copy linger.
		{ headers: { 'cache-control': 'no-cache' } }
	);
