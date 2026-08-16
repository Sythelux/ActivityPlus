<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getNotifications } from '$lib/api';
	import NotificationCard from '$lib/components/NotificationCard.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let notifications: Entity.Notification[] = $state([]);
	let loading: boolean = $state(false);
	let error: string | null = $state(null);

	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser) return;
		// Wait until an access token is present, same guard as the home feed.
		if (!isAuthenticated) return;

		let cancelled = false;
		loading = true;
		error = null;

		getNotifications()
			.then((list) => {
				if (cancelled) return;
				notifications = list;
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error = err instanceof Error ? err.message : 'Failed to load your notifications.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>Notifications, Cuckoo.Plus</title>
</svelte:head>

<header class="app-header primary-theme-bg-color">
	<div class="app-header-inner">
		<h1 class="app-brand">Cuckoo.Plus</h1>
		<a class="back" href="/">Home</a>
	</div>
</header>

<main class="notifications">
	{#if !isAuthenticated}
		<p class="status-hint">Sign in to view your notifications.</p>
	{:else if loading}
		<p class="status-hint">Loading your notifications…</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if notifications.length === 0}
		<p class="status-hint">No notifications yet.</p>
	{:else}
		<div class="notification-list">
			{#each notifications as notification (notification.id)}
				<NotificationCard notification={notification} full />
			{/each}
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
	.back {
		color: #fff;
		font-weight: 600;
	}
	.notifications {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}
	.notification-list {
		max-width: 640px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.notification-list :global(.notification-card) {
		margin-bottom: 12px;
	}
</style>