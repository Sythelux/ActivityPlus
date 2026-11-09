<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveVideoProviders } from '$lib/config';
	import {
		getConversations,
		groupByParticipants,
		loadChatMessages,
		markChatRead,
		sendChatMessage,
		type ChatGroup
	} from '$lib/api/conversations';
	import { activeVideoProvider, callRoute } from '$lib/api/gatherings';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Gatherings: Mastodon direct messages as one chat per person (or set of
	 * people). Video calls appear only when a video call provider is set.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const myId = $derived($auth.currentUserAccount?.id ?? null);
	const videoProvider = $derived(
		activeVideoProvider(effectiveVideoProviders($settings.videoProviders, $adminConfig.videoProviders))
	);

	let chats = $state<ChatGroup[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let selectedKey = $state<string | null>(null);
	let messages = $state<Entity.Status[]>([]);
	let loadingMessages = $state(false);
	let draft = $state('');
	let sending = $state(false);

	const selected = $derived(chats.find((chat) => chat.key === selectedKey) ?? null);

	function chatName(chat: ChatGroup): string {
		return chat.accounts.map((a) => a.display_name || a.username).join(', ') || '\u2013';
	}

	async function loadChats(): Promise<void> {
		loading = true;
		error = null;
		try {
			chats = groupByParticipants(await getConversations());
		} catch {
			error = translateCurrent(I18nTags.gatherings.failed);
		} finally {
			loading = false;
		}
	}

	async function openChat(chat: ChatGroup): Promise<void> {
		selectedKey = chat.key;
		messages = [];
		loadingMessages = true;
		try {
			messages = await loadChatMessages(chat);
			if (chat.unread) {
				await markChatRead(chat);
				chat.unread = false;
			}
		} catch {
			error = translateCurrent(I18nTags.gatherings.failed);
		} finally {
			loadingMessages = false;
		}
	}

	async function send(text: string): Promise<void> {
		if (!selected || !text.trim()) return;
		sending = true;
		try {
			const status = await sendChatMessage(selected, text.trim());
			messages = [...messages, status];
			selected.lastStatus = status;
		} catch {
			error = translateCurrent(I18nTags.gatherings.failed);
		} finally {
			sending = false;
		}
	}

	async function submit(): Promise<void> {
		const text = draft;
		draft = '';
		await send(text);
	}

	async function startCall(): Promise<void> {
		if (!videoProvider || !selected) return;
		const room = videoProvider.createRoom();
		window.open(callRoute(room), '_blank', 'noopener');
		await send(translateCurrent(I18nTags.gatherings.dm_text, { url: room.url }));
	}

	$effect(() => {
		if (browser && isAuthenticated) void loadChats();
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.gatherings.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--grid gatherings">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.gatherings.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.pageCopy.gatherings_sub)} />
		<aside class="roster card-surface">
			{#if loading}
				<EmptyState tone="loading" title={$t(I18nTags.gatherings.loading)} compact />
			{:else if chats.length === 0}
				<EmptyState
					icon="chat_bubble_outline"
					title={$t(I18nTags.gatherings.empty)}
					description={$t(I18nTags.pageCopy.empty_conversations_hint)}
					compact
				/>
			{/if}
			<ul>
				{#each chats as chat (chat.key)}
					<li>
						<button
							type="button"
							class="roster-row"
							class:active={chat.key === selectedKey}
							onclick={() => openChat(chat)}
						>
							{#if chat.accounts[0]}
								<img class="avatar" src={chat.accounts[0].avatar} alt="" />
							{/if}
							<span class="roster-name">{chatName(chat)}</span>
							{#if chat.unread}<span class="unread-dot" aria-hidden="true"></span>{/if}
						</button>
					</li>
				{/each}
			</ul>
		</aside>

		<section class="chat card-surface">
			{#if error}
				<p class="hint error">{error}</p>
			{/if}
			{#if !selected}
				<p class="hint secondary-read-text-color">{$t(I18nTags.gatherings.pick)}</p>
			{:else}
				<header class="chat-head">
					<span class="chat-name">{chatName(selected)}</span>
					{#if videoProvider}
						<button type="button" class="call-btn" onclick={startCall} disabled={sending}>
							<span class="material-symbols-outlined">video_call</span>
							{$t(I18nTags.gatherings.video_call)}
						</button>
					{/if}
				</header>
				<div class="messages">
					{#if loadingMessages}
						<EmptyState tone="loading" title={$t(I18nTags.gatherings.loading)} compact />
					{/if}
					{#each messages as message (message.id)}
						<div class="bubble" class:mine={message.account.id === myId}>
							{@html sanitizeHtml(message.content)}
						</div>
					{/each}
				</div>
				<form
					class="reply"
					onsubmit={(e) => {
						e.preventDefault();
						void submit();
					}}
				>
					<input
						type="text"
						name="reply"
						bind:value={draft}
						placeholder={$t(I18nTags.gatherings.reply_placeholder)}
						aria-label={$t(I18nTags.gatherings.reply_placeholder)}
					/>
					<button type="submit" disabled={sending || !draft.trim()}>{$t(I18nTags.gatherings.send)}</button>
				</form>
			{/if}
		</section>
	{/if}
</div>

<style>
	/* The measure and the page's first step are the frame's: Events and
	   Gatherings share the 1080px grid role. This rule owns the two columns. */
	.gatherings {
		display: grid;
		grid-template-columns: minmax(200px, 280px) 1fr;
		gap: 16px;
	}
	/* Roster and chat are two ordinary cards: `.card-surface` owns hairline/
	   radius/fill/rest shadow, the padding and the shared min-height are
	   the row's role. */
	.roster,
	.chat {
		padding: 12px;
		min-height: 420px;
	}
	.chat {
		display: flex;
		flex-direction: column;
	}
	/* The description spans both columns of the roster/chat grid. */
	.gatherings :global(.page-header) {
		grid-column: 1 / -1;
		margin-bottom: 0;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.roster-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 6px;
		border: none;
		background: none;
		color: var(--text);
		text-align: left;
		cursor: pointer;
	}
	.roster-row.active,
	.roster-row:hover {
		background: color-mix(in srgb, var(--border-color) 40%, transparent);
	}
	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
	}
	.roster-name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.unread-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--area-gatherings);
	}
	.chat-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border-color);
	}
	.chat-name {
		font-weight: 400;
		color: var(--text);
	}
	.call-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border: none;
		background: var(--area-gatherings);
		color: var(--area-on-fill);
		padding: 4px 10px;
		border-radius: 2px;
		cursor: pointer;
	}
	.messages {
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px 0;
	}
	.bubble {
		max-width: 75%;
		padding: 6px 10px;
		border-radius: 2px;
		background: color-mix(in srgb, var(--border-color) 50%, transparent);
		color: var(--text);
		align-self: flex-start;
	}
	.bubble.mine {
		align-self: flex-end;
		background: color-mix(in srgb, var(--area-gatherings) 20%, transparent);
	}
	.bubble :global(p) {
		margin: 0;
	}
	.reply {
		display: flex;
		gap: 8px;
	}
	.reply input {
		flex: 1;
		padding: 6px 8px;
	}
	.hint {
		font-size: var(--type-button-size);
	}
	.error {
		color: var(--error);
	}
	@media (max-width: 640px) {
		.gatherings {
			grid-template-columns: 1fr;
			padding-block: 12px;
		}
	}
</style>
