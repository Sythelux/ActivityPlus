<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings, isNotificationInAppEnabled } from '$lib/stores/settings';
	import { getNotifications } from '$lib/api';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		notificationFilterDef,
		notificationFilterMatches,
		notificationFilterOf,
		type NotificationFilterId
	} from '$lib/notificationFilters';

	/**
	 * `/notifications`: one fetch, four views (issue #105).
	 *
	 * The Menubar above this page carries All / Mentions / Faved / Boosted as
	 * query params on the same route. The request does not know about them: the
	 * page fetches the list once, applies the in-app policy from Settings, and
	 * then narrows the result client-side, so switching a tab costs no network
	 * call and the policy stays the single gate on what may appear at all.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const filter = $derived(notificationFilterOf(page.url.searchParams.get('filter')));

	let notifications: Entity.Notification[] = $state([]);
	let loading: boolean = $state(false);
	let error: string | null = $state(null);

	/** Empty-state copy per tab; `all` keeps the existing generic wording. */
	const EMPTY_COPY_TAGS: Record<NotificationFilterId, { title: string; description: string }> = {
		all: {
			title: I18nTags.notifications.empty,
			description: I18nTags.pageCopy.empty_notifications_hint
		},
		mentions: {
			title: I18nTags.notifications.empty_mentions,
			description: I18nTags.notifications.empty_mentions_hint
		},
		faved: {
			title: I18nTags.notifications.empty_faved,
			description: I18nTags.notifications.empty_faved_hint
		},
		boosted: {
			title: I18nTags.notifications.empty_boosted,
			description: I18nTags.notifications.empty_boosted_hint
		}
	};

	const emptyState = $derived({
		icon: notificationFilterDef(filter).emptyIcon,
		title: $t(EMPTY_COPY_TAGS[filter].title),
		description: $t(EMPTY_COPY_TAGS[filter].description)
	});

	/** Everything the policy allowed, before the tab narrows it. */
	const visible = $derived(
		notifications.filter((notification) => notificationFilterMatches(filter, notification.type))
	);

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
		<EmptyState
			tone="signedOut"
			title={$t(I18nTags.notifications.sign_in_to_view)}
		/>
	{:else}
		<PageHeader description={$t(I18nTags.pageCopy.notifications_sub)} />
		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.notifications.loading)} />
		{:else if error}
			<EmptyState
				tone="error"
				title={$t(I18nTags.common.error)}
				description={error}
			/>
		{:else if visible.length === 0}
			<!-- The tab owns the wording: "nothing here" means something different
			     when you are looking at Mentions than when you are looking at All. -->
			<EmptyState
				icon={emptyState.icon}
				title={emptyState.title}
				description={emptyState.description}
			/>
		{:else}
			<div class="notification-list">
				{#each visible as notification (notification.id)}
					<NotificationCard notification={notification} full />
				{/each}
			</div>
		{/if}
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
	.notification-list :global(.notification-card) {
		margin-bottom: 12px;
	}
</style>
