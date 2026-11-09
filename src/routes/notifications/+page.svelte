<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings, isNotificationInAppEnabled } from '$lib/stores/settings';
	import { notifications as allNotifications, loadNotifications } from '$lib/stores/notifications';
	import { publishMarkers } from '$lib/stores/notificationRead';
	import { translateCurrent } from '$lib/i18n';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import NotificationClearAll from '$lib/components/NotificationClearAll.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		notificationFilterDef,
		notificationFilterMatches,
		notificationFilterOf,
		type NotificationFilterId
	} from '$lib/notificationFilters';

	/**
	 * `/notifications`: one store, four views.
	 *
	 * The Menubar above this page carries All / Mentions / Faved / Boosted as
	 * query params on the same route. The request does not know about them: the
	 * shared notifications store holds the fetched page, this page applies the
	 * in-app policy from Settings, and then narrows the result client-side, so
	 * switching a tab costs no network call and the policy stays the single gate
	 * on what may appear at all.
	 *
	 * It reads `$lib/stores/notifications` rather than its own copy: the bell
	 * panel shows the same array, so a streamed notification, a refresh or a
	 * clear-all in one is visible in the other without a reload.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const filter = $derived(notificationFilterOf(page.url.searchParams.get('filter')));

	const loading = $derived($allNotifications.loading);
	const error = $derived($allNotifications.error);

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
		$allNotifications.items
			.filter((notification) => isNotificationInAppEnabled($settings, notification.type))
			.filter((notification) => notificationFilterMatches(filter, notification.type))
	);

	/**
	 * Mount: revalidate through the shared store (a cache paint happens on its
	 * own, so the list is never blank while this runs), then publish the read
	 * watermark, landing on `/notifications` means the rows have been
	 * read. The publish goes last so it reports the ids this page actually has.
	 */
	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser) return;
		// Wait until an access token is present, same guard as the home feed.
		if (!isAuthenticated) return;
		void loadNotifications(true).then(() => publishMarkers().catch(() => {}));
	});

	/** The failed-load copy, translated once at render time. */
	const errorMessage = $derived(
		error === null ? translateCurrent(I18nTags.notifications.failed_to_load) : error
	);
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.notifications)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--reading">
	{#if !isAuthenticated}
		<EmptyState
			tone="signedOut"
			title={$t(I18nTags.notifications.sign_in_to_view)}
		/>
	{:else}
		<PageHeader description={$t(I18nTags.pageCopy.notifications_sub)} />
		<div class="page-actions">
			<!-- Clear-all: the same control, and the same store, as
			     the bell's footer. -->
			<NotificationClearAll />
		</div>
		{#if loading && visible.length === 0}
			<EmptyState tone="loading" title={$t(I18nTags.notifications.loading)} />
		{:else if error && visible.length === 0}
			<EmptyState
				tone="error"
				title={$t(I18nTags.common.error)}
				description={errorMessage}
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
</div>

<style>
	/* The global top bar (layout) replaces the old per-page header. */
	.page-actions {
		display: flex;
		justify-content: flex-end;
		max-width: 640px;
		margin-bottom: 8px;
	}
	.notification-list {
		max-width: 640px;
	}
	.notification-list :global(.notification-card) {
		margin-bottom: 12px;
	}
</style>
