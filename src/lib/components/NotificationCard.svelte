<script lang="ts">
	import type { Entity } from 'megalodon';
	import { goto } from '$app/navigation';
	import { sanitizeHtml } from '$lib/sanitize';
	import { getFromNowTime } from '$lib/formatter';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		actorForNotification,
		actorDisplayName,
		describeNotification,
		notificationSnippetHtml,
		notificationTargetHref
	} from '$lib/notifications';
	import StatusCard from '$lib/components/StatusCard.svelte';

	/**
	 * One notification card in 2013-style (ported from the old Vue
	 * per-type cards `src.bak/components/Notifications/components/*`): actor
	 * avatar + display name, a verb line ("mentioned you", "reposted your
	 * post", "plussed your post", "added you to a circle"), relative time and
	 * the referenced status inline.
	 *
	 * Clicking the card navigates to the referenced status (or the actor's
	 * profile for follows). With `full` (the /notifications page), the status
	 * renders as a full interactive StatusCard; otherwise (the sidebar panel)
	 * it renders as a compact clamped snippet.
	 */
	let { notification, full = false }: { notification: Entity.Notification; full?: boolean } = $props();

	const actor = $derived(actorForNotification(notification));
	const desc = $derived(describeNotification(notification));
	const verbLine = $derived($t(desc.key, desc.params));
	const displayName = $derived(actor ? sanitizeHtml(actorDisplayName(actor)) : '');
	const createdAt = $derived(getFromNowTime(notification.created_at));
	const profileHref = $derived(actor ? `/accounts/${encodeURIComponent(actor.acct)}` : null);
	const targetHref = $derived(notificationTargetHref(notification));
	const snippetHtml = $derived(
		notification.status ? notificationSnippetHtml(notification.status) : ''
	);

	function onCardClick(event: MouseEvent) {
		if (!targetHref) return;
		// Never navigate when the click landed on a link or button (avatar,
		// display name, inline status links).
		const el = event.target as HTMLElement | null;
		if (el?.closest('a, button')) return;
		void goto(targetHref);
	}

	function onCardKeydown(event: KeyboardEvent) {
		if (!targetHref) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			const el = event.target as HTMLElement | null;
			if (el?.closest('a, button')) return;
			void goto(targetHref);
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -- the card is only
     interactive (role/tabindex) when there is a `targetHref`; static analysis
     can't resolve the conditional, so the guard is intentional. -->
<div
	class="notification-card dialog-theme-bg-color"
	class:clickable={Boolean(targetHref)}
	role={targetHref ? 'button' : undefined}
	tabindex={targetHref ? 0 : undefined}
	aria-label={targetHref ? $t(I18nTags.notifications.open) : undefined}
	onclick={onCardClick}
	onkeydown={onCardKeydown}
>
	<div class="notification-header">
		{#if actor && profileHref}
			<a class="avatar-link" href={profileHref}>
				<img class="avatar" src={actor.avatar} alt="" />
			</a>
		{:else}
			<span class="avatar-placeholder">
				<span class="material-symbols-outlined">account_circle</span>
			</span>
		{/if}

		<div class="notification-meta">
			{#if actor && profileHref}
				<a class="display-name" href={profileHref}>{@html displayName}</a>
			{/if}
			<span class="verb secondary-read-text-color">
				<span class="material-symbols-outlined verb-icon">{desc.icon}</span>
				<span class="verb-text">{verbLine}</span>
			</span>
		</div>

		<time class="created-at" datetime={notification.created_at}>{createdAt}</time>
	</div>

	{#if full && notification.status}
		<div class="notification-status">
			<StatusCard status={notification.status} chrome="flat" />
		</div>
	{:else if snippetHtml}
		<div class="notification-snippet" class:clickable={Boolean(targetHref)}>{@html snippetHtml}</div>
	{/if}
</div>

<style>
	.notification-card {
		/* The one surface of a notification: the status inside it is
		   rendered flat, so this border and shadow never double up. The inline
		   padding is a token because the embedded card cancels it below. */
		--notification-card-pad-x: 16px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 12px var(--notification-card-pad-x);
		margin-bottom: 12px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.notification-card.clickable {
		cursor: pointer;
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
		font-weight: 400;
		line-height: 1.4;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.display-name:hover {
		text-decoration: none;
	}

	.verb {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: var(--type-body-size);
	}
	.verb-icon {
		font-size: var(--icon-nav);
	}

	.created-at {
		color: var(--secondary-text);
		font-size: var(--type-body-size);
		flex-shrink: 0;
	}

	.notification-status {
		/* The embedded card keeps its own 16px interior padding, so cancel this
		   card's inline padding around it: the status lines up with the header
		   above and the notification still reads as one surface. */
		margin: 8px calc(var(--notification-card-pad-x) * -1) 0;
	}
	.notification-status :global(.status-card) {
		margin-bottom: 0;
	}

	.notification-snippet {
		margin-top: 6px;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
		word-wrap: break-word;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		line-clamp: 3;
		overflow: hidden;
	}
	.notification-snippet.clickable {
		cursor: pointer;
	}
	.notification-snippet :global(p) {
		margin: 0 0 6px 0;
	}
	.notification-snippet :global(p:last-child) {
		margin-bottom: 0;
	}
</style>