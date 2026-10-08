import { redirect } from '@sveltejs/kit';
import type { Load } from '@sveltejs/kit';
import { get } from 'svelte/store';
import { auth } from '$lib/stores/auth';

/**
 * Auth guard. The access token lives only in localStorage, so it is never
 * available during SSR (the server has no token). This guard therefore only
 * acts on the client, after hydration, where the store has re-read the
 * persisted token.
 *
 * Any authenticated-only route redirects to /login when the user is signed
 * out. The /login route itself is exempt so the OAuth flow (which returns to
 * `/login?code=...` before a token exists) is never bounced back on itself.
 *
 * SSR is off: every store reads `localStorage`, which only exists in the
 * browser. The Node adapter still serves the shell, the static assets and the
 * stateless `/config.json` deployment-config endpoint, it renders no pages and
 * stores no user data.
 */
export const ssr = false;

export const load: Load = ({ url }) => {
	if (typeof window === 'undefined') return;

	const isLoginRoute = url.pathname === '/login';
	const hasOAuthCode = url.searchParams.has('code');

	// A URL carrying a pending OAuth code is a callback: never bounce it (that
	// would drop the code), send it to /login where the code is exchanged.
	if (!get(auth).accessToken && !isLoginRoute && hasOAuthCode) {
		throw redirect(302, `/login?${url.searchParams.toString()}`);
	}

	if (!get(auth).accessToken && !isLoginRoute) {
		throw redirect(302, '/login');
	}
};