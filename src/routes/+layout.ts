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
 */
export const load: Load = ({ url }) => {
	if (typeof window === 'undefined') return;

	const isLoginRoute = url.pathname === '/login';
	if (!get(auth).accessToken && !isLoginRoute) {
		throw redirect(302, '/login');
	}
};