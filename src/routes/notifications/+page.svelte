<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getNotifications } from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import StatusCard from '$lib/components/StatusCard.svelte';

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

	function formatTime(iso: string): string {
		const d = new Date(iso);
		const now = Date.now();
		const diff = now - d.getTime();
		const mins = Math.floor(diff / 60_000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours}h`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d`;
		return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
	}

	/**
	 * Human-readable line (the verb) and an icon per notification type.
	 * Mirrors the old Vue conventions (src.bak/components/Notifications) where
	 * each type got its own card, but expanded to cover poll/status/move.
	 */
	function describe(n: Entity.Notification): { icon: string; line: string } {
		switch (n.type) {
			case 'mention':
				return { icon: 'comment', line: 'mentioned you' };
			case 'reblog':
				return { icon: 'repeat', line: 'boosted your status' };
			case 'favourite':
				return { icon: 'star_border', line: 'favourited your status' };
			case 'follow':
				return { icon: 'person_add', line: 'followed you' };
			case 'poll':
				return { icon: 'poll', line: 'poll ended' };
			case 'status':
				return { icon: 'edit', line: 'posted on your profile' };
			case 'move':
				return n.target
					? { icon: 'swap_horiz', line: `moved to @${n.target.acct}` }
					: { icon: 'swap_horiz', line: 'moved to a new account' };
			default:
				return { icon: 'notifications', line: 'has an update for you' };
		}
	}

	/**
	 * The actor shown for a notification. Nearly every type carries `account`;
	 * status-carrying notifications fall back to the status author if absent.
	 */
	function actorFor(n: Entity.Notification): Entity.Account | null {
		return n.account ?? n.status?.account ?? null;
	}

	function profileHref(account: Entity.Account): string {
		return `/accounts/${encodeURIComponent(account.acct)}`;
	}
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
				{@const actor = actorFor(notification)}
				{@const desc = describe(notification)}
				{@const displayName = actor ? sanitizeHtml(actor.display_name || actor.username) : ''}
				{@const createdAt = formatTime(notification.created_at)}
				<div class="notification-card dialog-theme-bg-color">
					<div class="notification-header">
						{#if actor}
							<a class="avatar-link" href={profileHref(actor)}>
								<img class="avatar" src={actor.avatar} alt="" />
							</a>
						{:else}
							<span class="avatar-placeholder">
								<span class="material-icons">account_circle</span>
							</span>
						{/if}

						<div class="notification-meta">
							{#if actor}
								<a class="display-name" href={profileHref(actor)}>{@html displayName}</a>
							{/if}
							<span class="verb secondary-read-text-color">
								<span class="material-icons verb-icon">{desc.icon}</span>
								<span class="verb-text">{desc.line}</span>
							</span>
						</div>

						<time class="created-at" datetime={notification.created_at}>{createdAt}</time>
					</div>

					{#if notification.status}
						<div class="notification-status">
							<StatusCard status={notification.status} />
						</div>
					{/if}
				</div>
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
	.notification-card {
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 8px;
		padding: 12px 16px;
		margin-bottom: 12px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.notification-header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 4px;
	}
	.avatar-link {
		flex-shrink: 0;
		display: flex;
		line-height: 0;
	}
	.avatar-link:hover {
		text-decoration: none;
	}
	.avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.avatar-placeholder {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--secondary-text);
		background: var(--background);
	}
	.notification-meta {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.display-name {
		font-weight: 600;
		line-height: 1.2;
		color: var(--text);
	}
	.display-name:hover {
		text-decoration: none;
	}
	.verb {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.85rem;
	}
	.verb-icon {
		font-size: 16px;
	}
	.created-at {
		color: var(--secondary-text);
		font-size: 0.85rem;
		flex-shrink: 0;
	}
	.notification-status {
		margin-top: 8px;
	}
	.notification-status :global(.status-card) {
		margin-bottom: 0;
	}
</style>