<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings, isNotificationInAppEnabled } from '$lib/stores/settings';
	import { getNotifications } from '$lib/api';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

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
				// Respect the per-type "In-app" policy from Settings (default on).
				const policy = $settings;
				notifications = list.filter((n) => isNotificationInAppEnabled(policy, n.type));
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error = err instanceof Error ? err.message : translateCurrent(I18nTags.notifications.failed_to_load);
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
	<title>{$t(I18nTags.drawer.notifications)}, {APP_NAME}</title>
</svelte:head>

<main class="notifications">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.notifications.sign_in_to_view)}</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.notifications.loading)}</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if notifications.length === 0}
		<p class="status-hint">{$t(I18nTags.notifications.empty)}</p>
	{:else}
		<div class="notification-list">
			{#each notifications as notification (notification.id)}
				<NotificationCard notification={notification} full />
			{/each}
		</div>
	{/if}
</main>

<style>
	/* The global top bar (layout) replaces the old per-page header. */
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