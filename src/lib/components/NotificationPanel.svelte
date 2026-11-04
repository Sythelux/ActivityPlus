<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		settings,
		isNotificationInAppEnabled,
		isNotificationDesktopEnabled
	} from '$lib/stores/settings';
	import { getNotifications, openStream } from '$lib/api';
	import { emitBrowserNotification, requestNotificationPermission } from '$lib/notifications';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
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
	 * - Clicking the bell opens a 2013-style panel anchored under it with
	 *   the latest ~20 notifications (fetched fresh on open).
	 * - The "Desktop notifications" toggle (owned by the settings store, so
	 *   the Settings page stays in sync) lazily requests permission and
	 *   enables polling: while the app is open, signed in and the toggle is
	 *   on, notifications are re-fetched every 60s and anything new fires a
	 *   Web Notification (actor name, snippet, avatar). The first poll only
	 *   seeds the seen-set so existing notifications are not re-broadcast.
	 *   Per-type toggles from Settings filter both the list and the alerts.
	 * - Escape or clicking outside closes the panel (the same pattern
	 *   SelectMenu and Popover use).
	 */

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let open = $state(false);
	let notifications: Entity.Notification[] = $state([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let permissionDenied = $state(false);
	let seenIds = $state(new Set<string>());
	let firstPoll = $state(true);
	// Set by the user-stream handler; the next poll tick yields to it
	// (stream-first, poll is the fallback, Fix 7).
	let streamDeliveredRecently = false;

	/** Keep only the types enabled in Settings (default on). */
	function inAppVisible(list: Entity.Notification[]): Entity.Notification[] {
		const state = $settings;
		return list.filter((n) => isNotificationInAppEnabled(state, n.type));
	}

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

	async function refresh(): Promise<void> {
		if (!browser || !isAuthenticated) return;
		loading = true;
		error = null;
		try {
			const list = await getNotifications();
			notifications = inAppVisible(list).slice(0, 20);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to load your notifications.';
		} finally {
			loading = false;
		}
	}

	// Refresh whenever the panel opens.
	$effect(() => {
		if (open) void refresh();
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
			try {
				const list = await getNotifications();
				if (cancelled) return;
				const fresh = inAppVisible(list).slice(0, 20);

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
			} catch {
				// Polling is best-effort; transient errors are ignored.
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
	 * Live items are pushed into the panel list (deduped, capped at 20) and
	 * fire a browser notification when the desktop toggle is on.
	 */
	function onStreamNotification(n: Entity.Notification): void {
		if (notifications.some((existing) => existing.id === n.id)) return;
		if (isNotificationInAppEnabled($settings, n.type)) {
			notifications = [n, ...notifications].slice(0, 20);
		}
		// Mark as seen so the polling fallback does not re-broadcast it.
		seenIds.add(n.id);
		streamDeliveredRecently = true;
		if ($settings.desktopNotifications && isNotificationDesktopEnabled($settings, n.type)) {
			emitBrowserNotification(n);
		}
	}

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		if (!open && !$settings.desktopNotifications) return;

		// Subscribes to the shared `home` stream: on Home this is the same
		// socket the timeline already holds, so notifications ride it instead
		// of opening a second connection (issue #117). The hub owns error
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
		badge={notifications.length}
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
				{:else if loading && notifications.length === 0}
					<p class="hint">{$t(I18nTags.notifications.loading)}</p>
				{:else if notifications.length === 0}
					<EmptyState
						icon="notifications_none"
						title={$t(I18nTags.notifications.empty)}
						description={$t(I18nTags.pageCopy.empty_notifications_hint)}
						compact
					/>
				{:else}
					<ul class="notification-list">
						{#each notifications as notification (notification.id)}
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