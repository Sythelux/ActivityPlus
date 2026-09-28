<script lang="ts">
	import { migrateStorageKey } from '$lib/storage';
	import { browser } from '$app/environment';
	import type { Entity, WebSocketInterface } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getNotifications, openStream } from '$lib/api';
	import { emitBrowserNotification, requestNotificationPermission } from '$lib/notifications';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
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
	 * - The "Desktop notifications" toggle lazily requests permission and
	 *   enables polling: while the app is open, signed in and the toggle is
	 *   on, notifications are re-fetched every 60s and anything new fires a
	 *   Web Notification (actor name, snippet, avatar). The first poll only
	 *   seeds the seen-set so existing notifications are not re-broadcast.
	 * - Escape or clicking outside closes the panel (same pattern as
	 *   ThemePicker).
	 */

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	const NOTIF_ENABLED_KEY = 'activityNotificationsEnabled';
	migrateStorageKey(NOTIF_ENABLED_KEY, ['cuckooNotificationsEnabled']);

	let open = $state(false);
	let notifications: Entity.Notification[] = $state([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let notifEnabled = $state(readEnabled());
	let permissionDenied = $state(false);
	let seenIds = $state(new Set<string>());
	let firstPoll = $state(true);
	// Set by the user-stream handler; the next poll tick yields to it
	// (stream-first, poll is the fallback, Fix 7).
	let streamDeliveredRecently = false;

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

	function readEnabled(): boolean {
		if (typeof localStorage === 'undefined') return false;
		return localStorage.getItem(NOTIF_ENABLED_KEY) === '1';
	}

	// Persist the toggle; always keep it in sync with the stored value.
	$effect(() => {
		if (typeof localStorage === 'undefined') return;
		if (notifEnabled) {
			localStorage.setItem(NOTIF_ENABLED_KEY, '1');
		} else {
			localStorage.removeItem(NOTIF_ENABLED_KEY);
		}
	});

	async function refresh(): Promise<void> {
		if (!browser || !isAuthenticated) return;
		loading = true;
		error = null;
		try {
			const list = await getNotifications();
			notifications = list.slice(0, 20);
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
	 * Poll for new notifications while signed in and the toggle is on.
	 * New ids fire a browser notification; the initial poll only seeds the
	 * seen-set so the app does not blast the user with everything on load.
	 */
	$effect(() => {
		if (!browser || !isAuthenticated || !notifEnabled) return;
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
				const fresh = list.slice(0, 20);

				if (!firstPoll) {
					// Newest-first, so walk backwards to keep chronological order.
					for (const n of fresh.slice().reverse()) {
						if (!seenIds.has(n.id)) emitBrowserNotification(n);
					}
				}
				firstPoll = false;

				for (const n of fresh) seenIds.add(n.id);
				// Cap the seen-set so it cannot grow without bound.
				if (seenIds.size > 500) {
					const kept = fresh.map((n) => n.id);
					seenIds = new Set(kept);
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
		if (notifEnabled) {
			notifEnabled = false;
			return;
		}
		// Lazily request permission on first enable (requires the user gesture).
		const granted = await requestNotificationPermission();
		if (granted) {
			notifEnabled = true;
			permissionDenied = false;
		} else {
			permissionDenied = true;
		}
	}

	/**
	 * Realtime notifications via the user stream ('notification' events).
	 * Live items are pushed into the panel list (deduped, capped at 20) and
	 * fire a browser notification when the desktop toggle is on. The socket
	 * is opened while signed in AND the panel is open or desktop
	 * notifications are enabled, there is no point keeping it alive
	 * otherwise, and stopped on unmount / when the conditions drop out.
	 * Best-effort: the fetch-on-open and the 60s poll remain as fallbacks.
	 */
	function onStreamNotification(n: Entity.Notification): void {
		if (notifications.some((existing) => existing.id === n.id)) return;
		notifications = [n, ...notifications].slice(0, 20);
		// Mark as seen so the polling fallback does not re-broadcast it.
		seenIds.add(n.id);
		streamDeliveredRecently = true;
		if (notifEnabled) emitBrowserNotification(n);
	}

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		if (!open && !notifEnabled) return;

		let socket: WebSocketInterface | null = null;
		let cancelled = false;

		openStream('home')
			.then((ws) => {
				if (cancelled) {
					ws.stop();
					return;
				}
				socket = ws;
				ws.on('notification', (n: Entity.Notification) => onStreamNotification(n));
				ws.start();
			})
			.catch((err: unknown) => {
				console.warn('[stream] notification stream unavailable:', err);
			});

		return () => {
			cancelled = true;
			socket?.stop();
			socket = null;
		};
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
					<p class="hint">{$t(I18nTags.notifications.empty)}</p>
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
				<a class="settings-link" href="/settings">Settings</a>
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
		border-bottom: 1px solid #e5e5e5;
	}

	.panel-title {
		font-size: 13px;
		font-weight: 700;
		color: #202124;
	}

	.view-all {
		font-size: 11px;
		color: #1a73e8;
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
		border-bottom: 1px solid #f1f3f4;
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
		color: #727785;
		font-size: 13px;
		text-align: center;
	}
	.hint.error {
		color: #db4437;
	}

	.panel-footer {
		border-top: 1px solid #e5e5e5;
		padding: 10px 12px;
	}

	.settings-link {
		font-size: 13px;
		color: #1a73e8;
		text-decoration: none;
	}
	.settings-link:hover {
		text-decoration: underline;
	}
</style>