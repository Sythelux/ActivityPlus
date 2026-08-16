<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getHomeTimeline } from '$lib/api';
	import StatusCard from '$lib/components/StatusCard.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const serverName = $derived($auth.mastodonServerUri);
	const currentUser = $derived($auth.currentUserAccount);

	let statuses: Entity.Status[] = $state([]);
	let loading: boolean = $state(false);
	let error: string | null = $state(null);

	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser) return;
		// Wait until an access token is present, either rehydrated from
		// localStorage on a returning visit, or set just before navigation
		// after the OAuth login flow completes.
		if (!isAuthenticated) return;

		let cancelled = false;
		loading = true;
		error = null;

		getHomeTimeline()
			.then((list) => {
				if (cancelled) return;
				statuses = list;
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error = err instanceof Error ? err.message : 'Failed to load your timeline.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	function logout(): void {
		auth.clearAuth();
		statuses = [];
	}
</script>

<svelte:head>
	<title>Home, Cuckoo.Plus</title>
</svelte:head>

<header class="app-header primary-theme-bg-color">
	<div class="app-header-inner">
		<h1 class="app-brand">Cuckoo.Plus</h1>
		{#if isAuthenticated}
			<div class="toolbar">
				{#if currentUser}
					<span class="user">{currentUser.display_name || currentUser.acct}</span>
				{/if}
				<span class="server">on {serverName}</span>
				<a class="nav-link" href="/notifications">Notifications</a>
				<button class="logout" onclick={logout}>Log out</button>
			</div>
		{:else}
			<a class="signin" href="/login">Sign in</a>
		{/if}
	</div>
</header>

<main class="home">
	{#if isAuthenticated}
		{#if loading}
			<p class="status-hint">Loading your home timeline…</p>
		{:else if error}
			<p class="status-hint error">{error}</p>
		{:else if statuses.length === 0}
			<p class="status-hint">No posts yet. Follow some people to fill your timeline.</p>
		{:else}
			<div class="timeline">
				{#each statuses as status (status.id)}
					<StatusCard {status} />
				{/each}
			</div>
		{/if}
	{:else}
		<div class="welcome dialog-theme-bg-color">
			<p class="welcome-text">Sign in with your Fediverse server to get started.</p>
			<a class="welcome-btn primary-theme-bg-color" href="/login">Sign in</a>
		</div>
	{/if}
</main>

<style>
	.app-header {
		position: sticky;
		top: 0;
		z-index: 10;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.2);
	}
	.app-header-inner {
		max-width: 720px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 12px 20px;
	}
	.app-brand {
		margin: 0;
		font-size: 18px;
		font-weight: 700;
		line-height: 1.2;
	}
	.toolbar {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 14px;
	}
	.user {
		font-weight: 600;
	}
	.server {
		color: rgba(255, 255, 255, 0.85);
	}
	.logout {
		cursor: pointer;
		border: none;
		border-radius: 4px;
		padding: 6px 12px;
		background: rgba(255, 255, 255, 0.18);
		color: #fff;
		font-family: var(--font-family);
		font-size: 14px;
	}
	.logout:hover {
		background: rgba(255, 255, 255, 0.3);
	}
	.nav-link {
		color: #fff;
		font-weight: 600;
	}
	.nav-link:hover {
		text-decoration: underline;
	}
	.signin {
		color: #fff;
		font-weight: 600;
	}
	.home {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.timeline {
		max-width: 640px;
	}
	.welcome {
		border-radius: 8px;
		padding: 24px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		text-align: center;
	}
	.welcome-text {
		margin: 0 0 16px;
	}
	.welcome-btn {
		display: inline-block;
		border-radius: 4px;
		padding: 10px 24px;
		color: #fff;
		font-weight: 600;
	}
	.welcome-btn:hover {
		text-decoration: none;
		opacity: 0.92;
	}
</style>