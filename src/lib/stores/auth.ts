import { writable, get } from 'svelte/store';
import generator from 'megalodon';
import type { OAuth, Entity } from 'megalodon';
import { detectSNS, clearSNSCache, getCachedSNS } from '$lib/api/detect';
import {
	ScopeRejectedError,
	fetchSupportedScopes,
	isScopeRejectionError,
	scopesForMode,
	type OAuthRegisterMode
} from '$lib/api/oauth_scopes';
import { APP_NAME } from '$lib/constants';
import { clearAdminFlagCache } from '$lib/api/adminFlagCache';
import { clearAcctCache } from '$lib/api/acctCache';
import { clearEntities } from '$lib/data/entities';

export { ScopeRejectedError };
export type { OAuthRegisterMode };

/**
 * Auth state mirrored from the legacy Vuex store (`src.bak/store/index.ts`).
 * Field names and localStorage keys are kept identical so existing sessions
 * carry over into the SvelteKit rewrite.
 *
 * `tokenScope` is the space-separated scope string from the token endpoint
 * (empty when the server omitted it). Used to decide whether the waffle Admin
 * entry still needs a second “request more scopes” authorize.
 */
export interface OAuthState {
	clientId: string;
	clientSecret: string;
	accessToken: string;
	tokenScope: string;
	code: string;
	mastodonServerUri: string;
	currentUserAccount: Entity.Account | null;
}

// Legacy localStorage keys (src.bak/store/index.ts). Do not rename.
// `tokenScope` is new (2026-09-24), not a legacy Vue key.
const KEYS = {
	clientId: 'clientId',
	clientSecret: 'clientSecret',
	accessToken: 'accessToken',
	tokenScope: 'tokenScope',
	code: 'code',
	mastodonServerUri: 'mastodonServerUri',
	currentUserAccount: 'currentUserAccount'
} as const;

const DEFAULT_SERVER_URI = 'https://mastodon.social';
const CLIENT_NAME = APP_NAME;
/** Leading slash included: the one thing a join must not double. */
const REDIRECT_PATH = '/login';
/** sessionStorage key: where to go after OAuth returns (admin grant → /admin). */
export const OAUTH_NEXT_KEY = 'oauth_next';

/**
 * The redirect URI sent to the provider, built in the one place both halves of
 * the OAuth dance read (registration and code exchange must match to the
 * character, or the exchange fails).
 *
 * `REDIRECT_PATH` already starts with `/`, so the origin and the path are
 * joined directly: interpolating `origin + '/' + path` put a second slash on
 * every request, `http://localhost:5173//login`, which the provider sends the
 * browser to, and SvelteKit answers 404 while the code never gets exchanged
 * (the admin re-grant). A trailing slash on the origin is
 * dropped for the same reason, and no base path is derived: the app is served
 * from the root.
 *
 * Pure and origin-injected so the unit assertion does not need a DOM.
 */
export function redirectUri(origin: string): string {
	return `${origin.replace(/\/+$/, '')}${REDIRECT_PATH}`;
}

function read(key: string): string {
	return typeof localStorage !== 'undefined' ? (localStorage.getItem(key) ?? '') : '';
}

function readAccount(): Entity.Account | null {
	if (typeof localStorage === 'undefined') return null;
	const raw = localStorage.getItem(KEYS.currentUserAccount);
	if (!raw) return null;
	try {
		return JSON.parse(raw) as Entity.Account;
	} catch {
		return null;
	}
}

function initial(): OAuthState {
	return {
		clientId: read(KEYS.clientId),
		clientSecret: read(KEYS.clientSecret),
		accessToken: read(KEYS.accessToken),
		tokenScope: read(KEYS.tokenScope),
		code: read(KEYS.code),
		mastodonServerUri: read(KEYS.mastodonServerUri) || DEFAULT_SERVER_URI,
		currentUserAccount: readAccount()
	};
}

function persistString(key: string, value: string): void {
	if (typeof localStorage === 'undefined') return;
	if (value) {
		localStorage.setItem(key, value);
	} else {
		localStorage.removeItem(key);
	}
}

function persistAccount(value: Entity.Account | null): void {
	if (typeof localStorage === 'undefined') return;
	if (value) {
		localStorage.setItem(KEYS.currentUserAccount, JSON.stringify(value));
	} else {
		localStorage.removeItem(KEYS.currentUserAccount);
	}
}

function createAuthStore() {
	const { subscribe, set, update } = writable<OAuthState>(initial());

	return {
		subscribe,

		setState: (state: OAuthState) => {
			persistString(KEYS.clientId, state.clientId);
			persistString(KEYS.clientSecret, state.clientSecret);
			persistString(KEYS.accessToken, state.accessToken);
			persistString(KEYS.tokenScope, state.tokenScope);
			persistString(KEYS.code, state.code);
			persistString(KEYS.mastodonServerUri, state.mastodonServerUri);
			persistAccount(state.currentUserAccount);
			set(state);
		},

		setToken: (accessToken: string) => {
			persistString(KEYS.accessToken, accessToken);
			update((s) => ({ ...s, accessToken }));
		},

		setServerUri: (mastodonServerUri: string) => {
			persistString(KEYS.mastodonServerUri, mastodonServerUri);
			clearSNSCache();
			update((s) => ({ ...s, mastodonServerUri }));
			// fire-and-forget detection for thin-layer routing (GTS/Pixelfed/Mastodon)
			detectSNS(mastodonServerUri).catch(() => {});
		},

		setCurrentUserAccount: (currentUserAccount: Entity.Account | null) => {
			persistAccount(currentUserAccount);
			update((s) => ({ ...s, currentUserAccount }));
		},

		clearAuth: () => {
			persistString(KEYS.clientId, '');
			persistString(KEYS.clientSecret, '');
			persistString(KEYS.accessToken, '');
			persistString(KEYS.tokenScope, '');
			persistString(KEYS.code, '');
			persistAccount(null);
			// Wash the cached admin probe (request-budget Fix 4): the grant
			// belongs to the previous server + account. Shared leaf module,
			// so no circular import with api/admin.ts.
			clearAdminFlagCache();
			clearEntities();
			clearAcctCache();
			if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(OAUTH_NEXT_KEY);
			set(initial());
		},

		/**
		 * Register this app against the configured server and store the returned
		 * client credentials. Returns the authorization URL to open in a browser.
		 *
		 * - `user` (default): base scopes only: first login never asks for admin.
		 * - `admin`: base + admin: second step from the waffle Admin entry after
		 *   `account.role` is known to be admin/mod.
		 *
		 * Discovers `scopes_supported` (RFC 8414) first; scope-422 throws
		 * `ScopeRejectedError` with the attempted list (and discovery list when known).
		 */
		registerApplication: async (mode: OAuthRegisterMode = 'user'): Promise<string> => {
			const state = get(auth);
			const sns = getCachedSNS(state.mastodonServerUri) ?? (await detectSNS(state.mastodonServerUri));
			const client = generator(sns, state.mastodonServerUri);
			const supported = await fetchSupportedScopes(state.mastodonServerUri);
			const scopes = scopesForMode(mode, supported);
			const redirectUris = redirectUri(location.origin);

			let appData: OAuth.AppData;
			try {
				appData = await client.registerApp(CLIENT_NAME, {
					scopes,
					redirect_uris: redirectUris
				});
			} catch (e) {
				if (isScopeRejectionError(e)) {
					throw new ScopeRejectedError(scopes, { cause: e, supported });
				}
				throw e;
			}

			const next: OAuthState = {
				...state,
				clientId: appData.client_id,
				clientSecret: appData.client_secret
			};
			persistString(KEYS.clientId, next.clientId);
			persistString(KEYS.clientSecret, next.clientSecret);
			set(next);
			return appData.url ?? '';
		},

		/**
		 * Exchange the authorization code for an access token.
		 * Persists `tokenScope` from the token endpoint when present.
		 */
		fetchAccessToken: async (code: string): Promise<string> => {
			const state = get(auth);
			const sns = getCachedSNS(state.mastodonServerUri) ?? (await detectSNS(state.mastodonServerUri));
			const client = generator(sns, state.mastodonServerUri);
			const tokenData: OAuth.TokenData = await client.fetchAccessToken(
				state.clientId,
				state.clientSecret,
				code,
				redirectUri(location.origin)
			);
			const tokenScope = tokenData.scope ?? '';
			const next: OAuthState = {
				...state,
				accessToken: tokenData.access_token,
				tokenScope,
				code
			};
			persistString(KEYS.accessToken, next.accessToken);
			persistString(KEYS.tokenScope, next.tokenScope);
			persistString(KEYS.code, next.code);
			// A new token (incl. the admin re-grant) can change the grant:
			// drop the stale admin probe so isAdmin() re-probes once.
			clearAdminFlagCache();
			set(next);
			return next.accessToken;
		}
	};
}

export const auth = createAuthStore();

// warm SNS cache for pnpm dev against GTS/Pixelfed/Mastodon without extra login
if (typeof window !== 'undefined') {
	const initialUri = get(auth).mastodonServerUri;
	if (initialUri) detectSNS(initialUri).catch(() => {});
}
