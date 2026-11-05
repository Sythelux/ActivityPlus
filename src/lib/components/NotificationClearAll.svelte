<script lang="ts">
	import { browser } from '$app/environment';
	import { auth } from '$lib/stores/auth';
	import { detectSNS, getCachedSNS, type SNSType } from '$lib/api/detect';
	import { getDetectedSNS } from '$lib/api';
	import { clearAllNotifications, notifications as allNotifications } from '$lib/stores/notifications';
	import { clearAllCapability } from '$lib/notificationActions';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * "Clear all" for the notification surfaces, on the panel footer
	 * and on `/notifications`.
	 *
	 * Three things this control refuses to do blindly:
	 *
	 * - **Show itself where the server cannot do it.** Pixelfed has no
	 *   `notifications/clear`, so the action is hidden rather than shown and
	 *   failing (`clearAllCapability`).
	 * - **Say "clear" where nothing is deleted.** Firefish's endpoint is
	 *   mark-all-as-read; there the control says "Mark all read" and the store
	 *   keeps the rows, advancing the watermark instead.
	 * - **Act without confirmation.** Deleting is irreversible and takes follow
	 *   notifications with it, so the first click only arms the action; the
	 *   copy says exactly that, in the style the classic UI confirms deletions
	 *   (an inline confirm, not a modal on top of a popover).
	 *
	 * A failure leaves the list untouched and says so; a success reports what
	 * happened and the shared store (and therefore the badge) is already updated.
	 */
	let { compact = false }: { compact?: boolean } = $props();

	const authenticated = $derived(Boolean($auth.accessToken));

	/** Painted from the cache first, and only probed when the cache is empty. */
	let sns = $state<SNSType>('mastodon');
	$effect(() => {
		const server = $auth.mastodonServerUri;
		if (!browser || !server) return;
		sns = getDetectedSNS();
		// Same rule as the client factory: a cached detection is the answer, and
		// only an unknown one is worth a request. Keeps this gate from adding a
		// probe to every mount.
		if (getCachedSNS(server)) return;
		let cancelled = false;
		detectSNS(server)
			.then((value) => {
				if (!cancelled) sns = value;
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	});

	const capability = $derived(clearAllCapability(sns));
	const clearing = $derived(capability === 'clear');
	const label = $derived(
		clearing ? $t(I18nTags.notifications.clear_all) : $t(I18nTags.notifications.mark_all_read)
	);
	const confirmText = $derived(
		clearing ? $t(I18nTags.notifications.clear_all_confirm) : $t(I18nTags.notifications.mark_all_read_confirm)
	);

	let confirming = $state(false);
	let busy = $state(false);
	let status = $state<'done' | 'failed' | null>(null);

	async function run(): Promise<void> {
		busy = true;
		status = null;
		try {
			await clearAllNotifications(clearing ? 'clear' : 'mark-read');
			status = 'done';
		} catch {
			status = 'failed';
		} finally {
			busy = false;
			confirming = false;
		}
	}

	const hasItems = $derived($allNotifications.items.length > 0);
</script>

{#if authenticated && capability !== 'none'}
	<div class="clear-all" class:compact>
		{#if hasItems}
			{#if confirming}
				<p class="confirm-text">{confirmText}</p>
				<div class="confirm-actions">
					<button class="btn" type="button" disabled={busy} onclick={() => (confirming = false)}>
						{$t(I18nTags.common.cancel)}
					</button>
					<button class="btn danger" type="button" disabled={busy} onclick={run}>
						{busy ? $t(I18nTags.common.loading) : label}
					</button>
				</div>
			{:else}
				<button
					class="btn trigger"
					class:danger-text={clearing}
					type="button"
					onclick={() => {
						status = null;
						confirming = true;
					}}
				>
					{label}
				</button>
			{/if}
		{/if}
		{#if status === 'done'}
			<span class="status">
				{clearing ? $t(I18nTags.notifications.clear_all_done) : $t(I18nTags.notifications.mark_all_read_done)}
			</span>
		{:else if status === 'failed'}
			<span class="status error">
				{clearing ? $t(I18nTags.notifications.clear_all_failed) : $t(I18nTags.notifications.mark_all_read_failed)}
			</span>
		{/if}
	</div>
{/if}

<style>
	.clear-all {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
	}
	.clear-all.compact {
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}
	.confirm-text {
		margin: 0;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		text-align: right;
	}
	.confirm-actions {
		display: flex;
		gap: 8px;
	}
	.btn {
		border: none;
		background: none;
		padding: 4px 10px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		color: var(--secondary-text);
		border-radius: 2px;
		cursor: pointer;
	}
	.btn:hover {
		background: var(--surface-hover);
	}
	.btn.trigger {
		padding: 4px 0;
		color: var(--primary);
	}
	/* `.danger` is the filled modifier (the confirm button). The trigger is a
	   text button, so its destructive state colours the ink and nothing else,
	   borrowing `.danger` would bring the fill and hide the label. */
	.btn.trigger.danger-text {
		color: var(--error);
	}
	.btn.danger {
		background: var(--error);
		color: var(--alternate-text);
		font-weight: 600;
	}
	.btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.status {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.status.error {
		color: var(--error);
	}
</style>
