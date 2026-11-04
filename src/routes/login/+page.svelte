<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { get } from 'svelte/store';
	import { auth, ScopeRejectedError, OAUTH_NEXT_KEY } from '$lib/stores/auth';
	import { createClient } from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	const DEFAULT_SERVER_URI = 'https://mastodon.social';

	// Reuse the server URI already persisted from a previous session.
	let serverUri = $state(get(auth).mastodonServerUri || DEFAULT_SERVER_URI);
	let loading = $state(false);
	let error = $state('');

	function errorMessage(e: unknown): string {
		// Server declined the requested scopes (user base attempt or admin grant).
		if (e instanceof ScopeRejectedError) {
			return $t(I18nTags.oauth.scopes_declined, { scopes: e.scopes.join(', ') });
		}
		if (e instanceof Error && e.message) return e.message;
		return $t(I18nTags.oauth.something_went_wrong);
	}

	/**
	 * Handle the OAuth redirect: the login page reloads with `?code=...` after
	 * the server authorizes the app. Exchange the code for a token, load the
	 * authenticated account, and continue to `oauth_next` (default home).
	 * Admin grant sets `oauth_next` to `/admin` before leaving for authorize.
	 */
	async function handleRedirect(code: string) {
		loading = true;
		error = '';
		const next =
			(typeof sessionStorage !== 'undefined' && sessionStorage.getItem(OAUTH_NEXT_KEY)) || '/';
		if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(OAUTH_NEXT_KEY);
		// Drop the code from the URL so a refresh won't re-exchange a spent code.
		history.replaceState({}, '', '/login');
		try {
			await auth.fetchAccessToken(code);
			const client = createClient();
			const account = await client.verifyAccountCredentials();
			auth.setCurrentUserAccount(account.data);
			await goto(next);
		} catch (e) {
			error = errorMessage(e);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const code = new URLSearchParams(location.search).get('code');
		if (code) {
			void handleRedirect(code);
		}
	});

	/**
	 * Register this app against the chosen server and send the browser to the
	 * server's authorization page.
	 */
	async function onSubmit() {
		const uri = serverUri.trim();
		if (!uri) {
			error = $t(I18nTags.oauth.please_enter_server_url);
			return;
		}
		loading = true;
		error = '';
		try {
			auth.setServerUri(uri);
			const authorizeUrl = await auth.registerApplication();
			if (!authorizeUrl) throw new Error($t(I18nTags.oauth.no_auth_url));
			// Redirect away; the page reloads with `?code=` on return.
			window.location.href = authorizeUrl;
		} catch (e) {
			error = errorMessage(e);
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.oauth.sign_in)}, {APP_NAME}</title>
</svelte:head>

<section class="login">
	<div class="login-card card-surface">
		<h1 class="login-brand">{APP_NAME}</h1>
		<p class="login-hint">{$t(I18nTags.oauth.sign_in_hint)}</p>

		{#if loading}
			<p class="login-status">{$t(I18nTags.oauth.please_wait)}</p>
		{:else if error}
			<p class="login-error" role="alert">{error}</p>
		{/if}

		<form onsubmit={(e) => { e.preventDefault(); void onSubmit(); }}>
			<label for="server-uri">{$t(I18nTags.oauth.server_url_label)}</label>
			<input
				id="server-uri"
				type="url"
				placeholder="https://mastodon.social"
				bind:value={serverUri}
				disabled={loading}
			/>
			<button type="submit" disabled={loading}>{$t(I18nTags.oauth.sign_in)}</button>
		</form>
	</div>
</section>

<style>
	.login {
		min-height: 100vh; /* fallback: no svh support */
		min-height: 100svh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
	}

	/* `.card-surface` owns hairline/radius/fill/rest shadow. The sign-in
	   panel had only drifted half the recipe (a shadow, no corner); it now reads
	   as the same ordinary card as the rest of the app. */
	.login-card {
		width: 100%;
		max-width: 360px;
		padding: 24px;
	}

	.login-brand {
		text-align: center;
		font-size: var(--type-title-size);
		font-weight: 600;
		line-height: var(--type-title-leading);
		padding: 0 14px;
		margin: 0 0 10px;
		color: var(--primary);
	}

	.login-hint {
		text-align: center;
		padding: 14px;
		font-size: var(--type-small-size);
		margin: 0 0 10px;
		font-weight: 400;
		color: var(--secondary-text);
	}

	.login-status {
		text-align: center;
		color: var(--secondary-text);
	}

	.login-error {
		text-align: center;
		color: var(--error);
		font-size: var(--type-button-size);
	}

	label {
		display: block;
		margin-bottom: 6px;
		font-size: var(--type-button-size);
		color: var(--secondary-text);
	}

	input {
		width: 100%;
		box-sizing: border-box;
		padding: 10px;
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		color: var(--text);
		border: 1px solid var(--border-color);
		background: var(--dialog-bg);
	}

	input:focus {
		outline: none;
		border-color: var(--secondary);
	}

	button {
		width: 100%;
		margin: 20px auto 0;
		display: block;
		padding: 10px;
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		font-weight: 600;
		border: none;
		background: var(--primary);
		color: var(--alternate-text);
		cursor: pointer;
	}

	button:hover {
		opacity: 0.92;
	}

	button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>