<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getStatus, getStatusContext } from '$lib/api';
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
			? `${sanitizeHtml(status.account.display_name || status.account.username)}, Cuckoo.Plus`
			: 'Status, Cuckoo.Plus'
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

		Promise.all([getStatus(id), getStatusContext(id)])
			.then(([statusData, contextData]) => {
				if (cancelled) return;
				status = statusData;
				context = contextData;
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

<header class="app-header primary-theme-bg-color">
	<div class="app-header-inner">
		<h1 class="app-brand">Cuckoo.Plus</h1>
		<a class="back" href="/">Home</a>
	</div>
</header>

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
					<StatusCard status={ancestor} onreply={openReply} />
				{/each}
			</section>
		{/if}

		<div class="main-status">
			<StatusCard status={status} navigable={false} onreply={openReply} />
		</div>

		{#if descendants.length > 0}
			<section class="thread-block">
				<p class="thread-label secondary-read-text-color">
					Replies ({descendants.length})
				</p>
				{#each descendants as descendant (descendant.id)}
					<StatusCard status={descendant} onreply={openReply} />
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