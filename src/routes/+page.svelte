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

<h1>Welcome to Cuckoo.Plus</h1>

{#if isAuthenticated}
	<div class="toolbar">
		{#if currentUser}
			<span class="user">{currentUser.display_name || currentUser.acct}</span>
		{/if}
		<span class="server">on {serverName}</span>
		<button class="logout" onclick={logout}>Log out</button>
	</div>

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
	<p>Sign in with your Fediverse server to get started.</p>
	<a href="/login">Sign in</a>
{/if}

<style>
	.toolbar {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 16px;
	}
	.user {
		font-weight: 600;
	}
	.server {
		color: #888;
		flex: 1;
	}
	.logout {
		cursor: pointer;
	}
	.status-hint {
		color: #666;
	}
	.status-hint.error {
		color: #b00020;
	}
	.timeline {
		max-width: 640px;
	}
</style>