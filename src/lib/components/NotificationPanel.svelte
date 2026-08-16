<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity, WebSocketInterface } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getNotifications, openStream } from '$lib/api';
	import { emitBrowserNotification, requestNotificationPermission } from '$lib/notifications';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The bell button + notifications popover for the top bar (it lives next
	 * to the user's avatar in the fixed header), ported from the old Vue
	 * `NotificationPanel.vue` / `Notifications/index.vue`.
	 *
	 * - Clicking the bell opens a the old network-style panel anchored under it with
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

	const NOTIF_ENABLED_KEY = 'cuckooNotificationsEnabled';

	let open = $state(false);
	let notifications: Entity.Notification[] = $state([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let notifEnabled = $state(readEnabled());
	let permissionDenied = $state(false);
	let seenIds = $state(new Set<string>());
	let firstPoll = $state(true);
	let rootEl = $state<HTMLDivElement | null>(null);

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

		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	});

	// Close on outside click or Escape while the panel is open.
	$effect(() => {
		if (!open) return;

		function onDocumentClick(event: MouseEvent): void {
			if (rootEl && !rootEl.contains(event.target as Node)) {
				open = false;
			}
		}
		function onKeydown(event: KeyboardEvent): void {
			if (event.key === 'Escape') open = false;
		}

		document.addEventListener('click', onDocumentClick);
		document.addEventListener('keydown', onKeydown);
		return () => {
			document.removeEventListener('click', onDocumentClick);
			document.removeEventListener('keydown', onKeydown);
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
	<div class="bell-wrap" bind:this={rootEl}>
		<button
			class="circle-btn bell-btn"
			class:active={open}
			onclick={() => (open = !open)}
			aria-label={$t(I18nTags.notifications.panel_title)}
			aria-haspopup="true"
			aria-expanded={open}
			title={$t(I18nTags.notifications.panel_title)}
		>
			<span class="material-icons">notifications</span>
		</button>

		{#if open}
			<div class="notification-panel dialog-theme-bg-color" role="dialog" aria-label={$t(I18nTags.notifications.panel_title)}>
				<header class="panel-header">
					<span class="panel-title">{$t(I18nTags.notifications.panel_title)}</span>
					<button
						class="circle-btn refresh-btn"
						onclick={() => void refresh()}
						aria-label={$t(I18nTags.notifications.refresh_notifications)}
						title={$t(I18nTags.notifications.refresh)}
					>
						<span class="material-icons">refresh</span>
					</button>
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
					<label class="toggle-row" title={$t(I18nTags.notifications.desktop_toggle_title)}>
						<input type="checkbox" checked={notifEnabled} onchange={() => void toggleEnabled()} />
						<span class="toggle-label">{$t(I18nTags.notifications.desktop_notifications)}</span>
					</label>
					{#if permissionDenied}
						<p class="hint">{$t(I18nTags.notifications.blocked_hint)}</p>
					{/if}
					<a class="see-all" href="/notifications" onclick={() => (open = false)}>{$t(I18nTags.notifications.see_all)}</a>
				</footer>
			</div>
		{/if}
	</div>
{/if}

<style>
	.bell-wrap {
		position: relative;
	}

	.bell-btn {
		margin: 0;
		background: none;
		color: var(--text);
	}
	.bell-btn:hover {
		box-shadow: none;
		background: rgba(0, 0, 0, 0.05);
	}
	.bell-btn.active {
		color: var(--primary);
		background: rgba(0, 0, 0, 0.05);
	}

	.notification-panel {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		width: 340px;
		max-width: calc(100vw - 48px);
		display: flex;
		flex-direction: column;
		max-height: calc(100vh - 140px);
		border: 1px solid var(--border-color);
		border-radius: 3px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
		z-index: 30;
	}

	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 8px 4px 16px;
		flex-shrink: 0;
	}

	.panel-title {
		font-weight: 700;
		font-size: 15px;
		color: var(--text);
	}

	.refresh-btn {
		margin: 0;
		background: none;
		font-size: 13px;
		color: var(--secondary-text);
	}
	.refresh-btn:hover {
		box-shadow: none;
		background: rgba(0, 0, 0, 0.05);
		color: var(--primary);
	}

	.panel-list {
		overflow-y: auto;
		overflow-x: hidden;
		padding: 4px 8px 8px;
	}

	.notification-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.notification-list :global(.notification-card) {
		margin-bottom: 6px;
		padding: 10px 12px;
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
		padding: 12px;
		color: var(--secondary-text);
		font-size: 14px;
	}
	.hint.error {
		color: var(--error);
	}

	.panel-footer {
		flex-shrink: 0;
		border-top: 1px solid var(--border-color);
		padding: 8px 16px;
	}

	.toggle-row {
		display: flex;
		align-items: center;
		gap: 8px;
		cursor: pointer;
		font-size: 14px;
		color: var(--text);
	}

	.toggle-label {
		user-select: none;
	}

	.see-all {
		display: block;
		margin-top: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
	}
</style>