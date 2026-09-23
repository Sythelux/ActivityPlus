import { writable, get } from 'svelte/store';
import generator from 'megalodon';
import type { OAuth, Entity } from 'megalodon';
import { detectSNS, clearSNSCache, getCachedSNS } from '$lib/api/detect';
import { APP_NAME } from '$lib/constants';

/**
 * Auth state mirrored from the legacy Vuex store (`src.bak/store/index.ts`).
 * Field names and localStorage keys are kept identical so existing sessions
 * carry over into the SvelteKit rewrite.
 */
export interface OAuthState {
	clientId: string;
	clientSecret: string;
	accessToken: string;
	code: string;
	mastodonServerUri: string;
	currentUserAccount: Entity.Account | null;
}

// Legacy localStorage keys (src.bak/store/index.ts). Do not rename.
const KEYS = {
	clientId: 'clientId',
	clientSecret: 'clientSecret',
	accessToken: 'accessToken',
	code: 'code',
	mastodonServerUri: 'mastodonServerUri',
	currentUserAccount: 'currentUserAccount'
} as const;

const DEFAULT_SERVER_URI = 'https://mastodon.social';
const CLIENT_NAME = APP_NAME;
const SCOPES = ['read', 'write', 'follow', 'admin:read', 'admin:write', 'admin'];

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
			persistString(KEYS.code, '');
			persistAccount(null);
			set(initial());
		},

		/**
		 * Register this app against the configured server and store the returned
		 * client credentials. Returns the authorization URL to open in a browser.
		 */
		registerApplication: async (): Promise<string> => {
			const state = get(auth);
			const sns = getCachedSNS(state.mastodonServerUri) ?? (await detectSNS(state.mastodonServerUri));
			const client = generator(sns, state.mastodonServerUri);
			const appData: OAuth.AppData = await client.registerApp(CLIENT_NAME, {
				scopes: SCOPES,
				redirect_uris: `${location.origin}/login`
			});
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
		 */
		fetchAccessToken: async (code: string): Promise<string> => {
			const state = get(auth);
			const sns = getCachedSNS(state.mastodonServerUri) ?? (await detectSNS(state.mastodonServerUri));
			const client = generator(sns, state.mastodonServerUri);
			const tokenData: OAuth.TokenData = await client.fetchAccessToken(
				state.clientId,
				state.clientSecret,
				code,
				`${location.origin}/login`
			);
			const next: OAuthState = {
				...state,
				accessToken: tokenData.access_token,
				code
			};
			persistString(KEYS.accessToken, next.accessToken);
			persistString(KEYS.code, next.code);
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