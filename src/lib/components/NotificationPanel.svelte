<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		settings,
		isNotificationInAppEnabled,
		isNotificationDesktopEnabled
	} from '$lib/stores/settings';
	import { openStream } from '$lib/api';
	import {
		notifications as allNotifications,
		loadNotifications,
		ingestNotification
	} from '$lib/stores/notifications';
	import { notificationRead, publishMarkers } from '$lib/stores/notificationRead';
	import { unreadCountOf } from '$lib/notificationRead';
	import { emitBrowserNotification, requestNotificationPermission } from '$lib/notifications';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import NotificationClearAll from '$lib/components/NotificationClearAll.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import PopupButton from '$lib/components/PopupButton.svelte';
	import Popover from '$lib/components/Popover.svelte';
	import { topbarPopup } from '$lib/stores/topbarPopup';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The bell button + notifications popover for the top bar (it lives next
	 * to the user's avatar in the fixed header), ported from the old Vue
	 * `NotificationPanel.vue` / `Notifications/index.vue`.
	 *
	 * - Clicking the bell opens a 2013-style panel anchored under it with the
	 *   latest notifications. The list is the *shared* store
	 *   (`$lib/stores/notifications`), not a private copy: the panel paints it
	 *   from cache the moment it opens and then revalidates, and `/notifications`
	 *   renders the very same array.
	 * - The badge is the **unread** count from the read watermark, not
	 *   `list.length`. That was the bug: 0 before the bell had ever been
	 *   clicked, 40 after, for items that were already read elsewhere.
	 * - The "Desktop notifications" toggle (owned by the settings store, so
	 *   the Settings page stays in sync) lazily requests permission and
	 *   enables polling: while the app is open, signed in and the toggle is
	 *   on, notifications are re-fetched every 60s and anything new fires a
	 *   Web Notification (actor name, snippet, avatar). The first poll only
	 *   seeds the seen-set so existing notifications are not re-broadcast.
	 *   Per-type toggles from Settings filter the list and the alerts.
	 * - Escape or clicking outside closes the panel (the same pattern
	 *   SelectMenu and Popover use).
	 *
	 * The decision, written down: **the stream subscription stays
	 * attached for the whole signed-in session**, not only while the panel is
	 * open or desktop notifications are on. On Home the hub hands back the very
	 * socket `TimelineWaterfall` already holds, so it costs nothing
	 * there; on other routes it is one socket that buys a live badge. Desktop
	 * notifications remain gated on their toggle, that gate is about the OS
	 * notification, not about knowing the count.
	 */

	/** Rows the popover shows; the store keeps the full fetched page. */
	const PANEL_LIMIT = 20;

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let open = $state(false);
	let permissionDenied = $state(false);
	let seenIds = $state(new Set<string>());
	let firstPoll = $state(true);
	// Set by the user-stream handler; the next poll tick yields to it
	// (stream-first, poll is the fallback, Fix 7).
	let streamDeliveredRecently = false;

	const loading = $derived($allNotifications.loading);
	const error = $derived($allNotifications.error);

	/** Keep only the types enabled in Settings (default on). */
	function inAppVisible(list: Entity.Notification[]): Entity.Notification[] {
		const state = $settings;
		return list.filter((n) => isNotificationInAppEnabled(state, n.type));
	}

	const visible = $derived(inAppVisible($allNotifications.items));
	const shown = $derived(visible.slice(0, PANEL_LIMIT));
	/**
	 * Unread, against the watermark: the count the reference mock shows in the
	 * red pill. Counted over the policy-visible items (a type switched off in
	 * Settings is not something this user is waiting to read) and over the whole
	 * fetched page, not just the 20 rows on screen.
	 */
	const unread = $derived(unreadCountOf(visible, $notificationRead.lastReadId));

	// Cross-close with WaffleMenu via shared store
	$effect(() => {
		if (open) {
			topbarPopup.set('notification');
		} else if ($topbarPopup === 'notification') {
			topbarPopup.set(null);
		}
	});

	$effect(() => {
		if ($topbarPopup !== 'notification' && open) {
			open = false;
		}
	});

	/**
	 * Open subscribes nothing new (the list is shared) but does revalidate, and
	 * both edges publish the read watermark: opening the panel is the
	 * moment the rows are looked at, closing it is the moment the reading is
	 * over. `wasOpen` keeps the first mount (open === false) from publishing:
	 * a boot nobody looked at must not mark the account read.
	 */
	let wasOpen = false;
	$effect(() => {
		const isOpen = open;
		if (!browser || !isAuthenticated) {
			wasOpen = isOpen;
			return;
		}
		if (isOpen && !wasOpen) {
			void loadNotifications(true).then(() => publishMarkers().catch(() => {}));
		} else if (!isOpen && wasOpen) {
			void publishMarkers().catch(() => {});
		}
		wasOpen = isOpen;
	});

	/**
	 * Poll for new notifications while signed in and the desktop toggle is
	 * on. New ids fire a browser notification; the initial poll only seeds the
	 * seen-set so the app does not blast the user with everything on load.
	 */
	$effect(() => {
		if (!browser || !isAuthenticated || !$settings.desktopNotifications) return;
		if (typeof window === 'undefined') return;

		let cancelled = false;

		const poll = async () => {
			// Fix 7: never poll a hidden tab (shared per-IP budget on GTS), and
			// skip the poll when the user stream just delivered (stream-first,
			// poll is the fallback for a dead socket).
			if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
			if (streamDeliveredRecently) {
				streamDeliveredRecently = false;
				return;
			}
			// Through the shared store, so the badge and `/notifications` move with
			// the poll instead of the poll being a private third fetch. The store
			// drops a result whose fetch spanned a clear-all, which is what
			// stops a poll from repainting deleted rows.
			const list = await loadNotifications(true);
			if (cancelled) return;
			const fresh = inAppVisible(list).slice(0, PANEL_LIMIT);

			if (!firstPoll) {
				// Newest-first, so walk backwards to keep chronological order.
				for (const n of fresh.slice().reverse()) {
					if (!seenIds.has(n.id) && isNotificationDesktopEnabled($settings, n.type)) {
						emitBrowserNotification(n);
					}
				}
			}
			firstPoll = false;

			for (const n of fresh) seenIds.add(n.id);
			// Cap the seen-set so it cannot grow without bound.
			if (seenIds.size > 500) {
				seenIds = new Set(fresh.map((n) => n.id));
			}
		};

		void poll();
		const timer = window.setInterval(() => void poll(), 60_000);
		const onVisibility = () => {
			// Resume promptly when the tab becomes visible again.
			if (document.visibilityState === 'visible') void poll();
		};
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			cancelled = true;
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	async function toggleEnabled(): Promise<void> {
		if ($settings.desktopNotifications) {
			settings.setDesktopNotifications(false);
			return;
		}
		// Lazily request permission on first enable (requires the user gesture).
		const granted = await requestNotificationPermission();
		if (granted) {
			settings.setDesktopNotifications(true);
			permissionDenied = false;
		} else {
			permissionDenied = true;
		}
	}

	/**
	 * Realtime notifications via the user stream ('notification' events).
	 * Live items go into the shared list (deduped, capped by the store) and
	 * fire a browser notification when the desktop toggle is on.
	 */
	function onStreamNotification(n: Entity.Notification): void {
		// The store holds the raw page; the per-type policy is applied at render
		// (and again for the desktop alert below), so nothing has to be re-fetched
		// to recover a type the user re-enables.
		ingestNotification(n);
		// Mark as seen so the polling fallback does not re-broadcast it.
		seenIds.add(n.id);
		streamDeliveredRecently = true;
		if ($settings.desktopNotifications && isNotificationDesktopEnabled($settings, n.type)) {
			emitBrowserNotification(n);
		}
	}

	$effect(() => {
		if (!browser || !isAuthenticated) return;

		// Subscribes to the shared `home` stream: on Home this is the same
		// socket the timeline already holds, so notifications ride it instead
		// of opening a second connection. The hub owns error
		// handling and backoff; close() only detaches this subscriber.
		const stream = openStream('home');
		stream.onNotification((n: Entity.Notification) => onStreamNotification(n));

		return () => stream.close();
	});
</script>

{#if isAuthenticated}
	<PopupButton
		icon="notifications"
		label={$t(I18nTags.notifications.panel_title)}
		badge={unread}
		bind:open
	>
		<Popover onclose={() => (open = false)}>
			<header class="panel-header">
				<span class="panel-title">{$t(I18nTags.notifications.panel_title)}</span>
				<a class="view-all" href="/notifications">View all</a>
			</header>

			<div class="panel-list">
				{#if error}
					<p class="hint error">{error}</p>
				{:else if loading && shown.length === 0}
					<p class="hint">{$t(I18nTags.notifications.loading)}</p>
				{:else if shown.length === 0}
					<EmptyState
						icon="notifications_none"
						title={$t(I18nTags.notifications.empty)}
						description={$t(I18nTags.pageCopy.empty_notifications_hint)}
						compact
					/>
				{:else}
					<ul class="notification-list">
						{#each shown as notification (notification.id)}
							<li>
								<NotificationCard notification={notification} />
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<footer class="panel-footer">
				<div class="footer-row">
					<label class="desktop-toggle">
						<input
							type="checkbox"
							name="desktop_notifications"
							checked={$settings.desktopNotifications}
							onchange={toggleEnabled}
						/>
						<span>{$t(I18nTags.notifications.desktop_notifications)}</span>
					</label>
					<a class="settings-link" href="/settings">Settings</a>
				</div>
				{#if permissionDenied}
					<span class="blocked-hint">{$t(I18nTags.notifications.blocked_hint)}</span>
				{/if}
				<!-- Clear-all: hidden where the server cannot do it,
				     relabelled where "clear" would lie. -->
				<NotificationClearAll compact />
			</footer>
		</Popover>
	</PopupButton>
{/if}

<style>
	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border-color);
	}

	.panel-title {
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}

	.view-all {
		font-size: var(--type-meta-size);
		color: var(--primary);
		text-decoration: none;
	}
	.view-all:hover {
		text-decoration: underline;
	}

	.panel-list {
		max-height: 380px;
		overflow-y: auto;
		overflow-x: hidden;
		padding: 4px 0;
	}

	.notification-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.notification-list :global(.notification-card) {
		margin-bottom: 0;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border-color);
		border-radius: 0;
		box-shadow: none;
	}
	.notification-list :global(.avatar) {
		width: 32px;
		height: 32px;
	}
	.notification-list :global(.avatar-placeholder) {
		width: 32px;
		height: 32px;
	}

	.hint {
		margin: 0;
		padding: 24px 16px;
		color: var(--secondary-text);
		font-size: var(--type-body-size);
		text-align: center;
	}
	.hint.error {
		color: var(--error);
	}

	.panel-footer {
		border-top: 1px solid var(--border-color);
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.footer-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.desktop-toggle {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-small-size);
		color: var(--text);
		cursor: pointer;
	}
	.desktop-toggle input {
		accent-color: var(--primary);
	}
	.blocked-hint {
		font-size: var(--type-small-size);
		color: var(--error);
	}

	.settings-link {
		font-size: var(--type-button-size);
		color: var(--primary);
		text-decoration: none;
	}
	.settings-link:hover {
		text-decoration: underline;
	}
</style>