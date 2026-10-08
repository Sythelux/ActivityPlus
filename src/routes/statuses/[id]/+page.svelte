<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getStatus, getStatusContext } from '$lib/api';
	import { getStatus as getCachedStatus, upsertStatus, upsertStatuses } from '$lib/data/entities';
	import { sanitizeHtml } from '$lib/sanitize';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';

	/**
	 * Status detail / thread page (ported from
	 * `src.bak/pages/statuses/_statusId.vue`). Fetches the status plus its
	 * `Entity.Context` (ancestors + descendants) and renders the whole thread:
	 * the conversation the status replies to above, the full status card in
	 * the middle, and its replies below. Replying from any card opens the
	 * compose dialog in reply mode and refreshes the thread on success.
	 */
	const id = $derived(page.params.id ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let status = $state<Entity.Status | null>(null);
	let context = $state<Entity.Context | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let refreshTick = $state(0);

	// Reply wiring: the detail page owns the compose dialog so the thread can
	// be refreshed after a reply is posted (cards call `openReply` instead of
	// opening their own dialog).
	let replyOpen = $state(false);
	let replyTarget = $state<Entity.Status | null>(null);

	const descendants = $derived(
		context ? [...context.descendants].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) : []
	);

	const title = $derived(
		status
			? `${sanitizeHtml(status.account.display_name || status.account.username)} - ${APP_NAME}`
			: `Status - ${APP_NAME}`
	);

	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser || !isAuthenticated || !id) return;
		void refreshTick;

		let cancelled = false;
		loading = true;
		error = null;
		status = null;
		context = null;

		// Fetch the status, then its thread context. A boost (`status.reblog`)
		// is the *wrapper* post: its own id has no descendants, so resolve the
		// thread against the ORIGINAL status id (visual-review #7), consistent
		// with the card's `loadContext(target.id)`.
		// Entity-store shortcut: a status seen in any timeline paints instantly
		// and only the context hits the network (2 requests → 1).
		const cached = getCachedStatus(id);
		if (cached) {
			status = cached;
			const ctxTargetId = cached.reblog?.id ?? cached.id;
			// Revalidate the painted status in the background (an upstream
			// edit must not paint stale forever); the context is the blocking path.
			void getStatus(id).then(
				(fresh) => {
					if (cancelled) return;
					if (JSON.stringify(fresh) !== JSON.stringify(cached)) {
						status = fresh;
						upsertStatus(fresh);
					}
				},
				() => undefined
			);
			getStatusContext(ctxTargetId)
				.then((contextData) => {
					if (cancelled || !contextData) return;
					context = contextData;
					upsertStatuses(contextData.ancestors ?? []);
					upsertStatuses(contextData.descendants ?? []);
				})
				.catch((err: unknown) => {
					if (cancelled) return;
					error =
						err instanceof Error && err.message
							? err.message
							: 'Could not load this status. It may have been deleted or is not visible to you.';
				})
				.finally(() => {
					if (!cancelled) loading = false;
				});
			return;
		}
		getStatus(id)
			.then((statusData) => {
				if (cancelled) return null;
				status = statusData;
				upsertStatus(statusData);
				const ctxTargetId = statusData.reblog?.id ?? statusData.id;
				return getStatusContext(ctxTargetId);
			})
			.then((contextData) => {
				if (cancelled || !contextData) return;
				context = contextData;
				upsertStatuses(contextData.ancestors ?? []);
				upsertStatuses(contextData.descendants ?? []);
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error =
					err instanceof Error && err.message
						? err.message
						: 'Could not load this status. It may have been deleted or is not visible to you.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	function openReply(targetStatus: Entity.Status) {
		replyTarget = targetStatus;
		replyOpen = true;
	}

	/**
	 * Prefill mentions for a reply (same logic as the card's own dialog,
	 * ported from the old `onReplyToStatus`): the target author first, then
	 * everyone else mentioned except the current user.
	 */
	function replyMentions(targetStatus: Entity.Status): string[] {
		const currentUserId = $auth.currentUserAccount?.id;
		const mentions: string[] = [];
		const pushAcct = (acctName: string) => {
			const bare = acctName.replace(/^@/, '');
			if (!mentions.includes(bare)) mentions.push(bare);
		};
		pushAcct(targetStatus.account.acct);
		for (const mention of targetStatus.mentions) {
			if (mention.id === targetStatus.account.id) continue;
			if (currentUserId && mention.id === currentUserId) continue;
			pushAcct(mention.acct);
		}
		return mentions;
	}
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<main class="status-detail">
	{#if !isAuthenticated}
		<p class="status-hint">Sign in to view statuses.</p>
	{:else if loading}
		<p class="status-hint">Loading status…</p>
	{:else if error}
		<div class="status-hint error">
			<p>{error}</p>
			<button class="retry-btn secondary-theme-text-color" type="button" onclick={() => refreshTick++}>
				Retry
			</button>
		</div>
	{:else if status}
		{#if context && context.ancestors.length > 0}
			<section class="thread-block">
				<p class="thread-label secondary-read-text-color">In reply to</p>
				{#each context.ancestors as ancestor (ancestor.id)}
					<StatusCard status={ancestor} detailMode onreply={openReply} />
				{/each}
			</section>
		{/if}

		<div class="main-status">
			<StatusCard status={status} detailMode navigable={false} onreply={openReply} />
		</div>

		{#if descendants.length > 0}
			<section class="thread-block">
				<p class="thread-label secondary-read-text-color">
					Replies ({descendants.length})
				</p>
				{#each descendants as descendant (descendant.id)}
					<StatusCard status={descendant} detailMode onreply={openReply} />
				{/each}
			</section>
		{/if}
	{/if}
</main>

<ComposeDialog
	open={replyOpen}
	in_reply_to_id={replyTarget?.id}
	presetMentions={replyTarget ? replyMentions(replyTarget) : []}
	onclose={() => (replyOpen = false)}
	onposted={() => refreshTick++}
/>

<style>
	/* The global top bar (layout) replaces the old per-page header. */
	.status-detail {
		max-width: 530px;
		margin: 0 auto;
		padding: 20px;
	}
	.thread-block {
		margin-bottom: 16px;
	}
	.thread-label {
		font-size: 13px;
		margin: 0 0 8px;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.main-status {
		margin-bottom: 16px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.retry-btn {
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 14px;
		margin-top: 8px;
	}
</style>