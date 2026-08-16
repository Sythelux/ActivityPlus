<script lang="ts">
	import type { Entity } from 'megalodon';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { sanitizeHtml } from '$lib/sanitize';
	import { getFromNowTime, formatFullDate, formatCompactNumber } from '$lib/formatter';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		reblogStatus,
		unreblogStatus,
		favouriteStatus,
		unfavouriteStatus
	} from '$lib/api';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';

	/**
	 * The full status card (ported from src.bak/components/StatusCard/*):
	 * header, spoiler handling, content, link preview, media panel and a full
	 * action bar (reply / boost / favourite / copy link). Clicking the card
	 * body navigates to `/statuses/<id>` unless `navigable` is false (the
	 * detail page renders itself) or the click landed on an interactive
	 * element (links, buttons, media controls).
	 */
	let {
		status,
		navigable = true,
		onreply
	}: {
		status: Entity.Status;
		/** When true (default), clicking the card body opens the status detail page. */
		navigable?: boolean;
		/**
		 * Optional handler for the Reply button (used by the detail page so it
		 * can refresh the thread after posting). When omitted the card opens
		 * its own ComposeDialog in reply mode.
		 */
		onreply?: (status: Entity.Status) => void;
	} = $props();

	const target = $derived(status.reblog ?? status);
	const isReblog = $derived(Boolean(status.reblog));

	const displayName = $derived(sanitizeHtml(target.account.display_name || target.account.username));
	const content = $derived(sanitizeHtml(target.content));
	const spoilerText = $derived(sanitizeHtml(target.spoiler_text));
	const acct = $derived(target.account.acct);
	const avatar = $derived(target.account.avatar);
	const profileHref = $derived(`/accounts/${encodeURIComponent(target.account.acct)}`);
	const createdAt = $derived(getFromNowTime(target.created_at));
	const fullDate = $derived(formatFullDate(target.created_at));
	const detailHref = $derived(`/statuses/${status.id}`);

	const mediaList = $derived(target.media_attachments.slice(0, 4));
	const mediaCount = $derived(mediaList.length);

	/** Link previews only render for `link` cards (old `StatusCardTypes.LINK`). */
	const hasCard = $derived(
		Boolean(target.card && target.card.type === 'link' && (target.card.image || target.card.title))
	);

	/** Direct-message statuses cannot be boosted (old SimpleActionBar rule). */
	const canBoost = $derived(target.visibility !== 'direct');

	// --- spoiler / sensitive reveal state ---
	let spoilerRevealed = $state(false);
	let sensitiveRevealed = $state(false);

	// --- action bar state (optimistic overrides of the server-provided values) ---
	let favOverrides = $state<{ favourited: boolean; count: number } | null>(null);
	let reblogOverrides = $state<{ reblogged: boolean; count: number } | null>(null);
	let actionBusy: 'reblog' | 'favourite' | null = $state(null);
	let copied = $state(false);

	const favourited = $derived(favOverrides ? favOverrides.favourited : Boolean(target.favourited));
	const favouritesCount = $derived(favOverrides ? favOverrides.count : target.favourites_count);
	const reblogged = $derived(reblogOverrides ? reblogOverrides.reblogged : Boolean(target.reblogged));
	const reblogsCount = $derived(reblogOverrides ? reblogOverrides.count : target.reblogs_count);

	// Localized action labels (re-resolve on locale change).
	const boostLabel = $derived($t(reblogged ? I18nTags.statusCard.undo_boost : I18nTags.statusCard.boost));
	const favouriteLabel = $derived(
		$t(favourited ? I18nTags.statusCard.remove_favourite : I18nTags.statusCard.favourite)
	);
	const copyLinkLabel = $derived($t(I18nTags.statusCard.copy_link));
	const copiedLabel = $derived($t(I18nTags.statusCard.copied));

	// --- reply dialog (self-contained mode) ---
	let replyOpen = $state(false);
	let replyTarget = $state<Entity.Status | null>(null);

	/**
	 * Prefill mentions for a reply, ported from the old `onReplyToStatus`
	 * (src.bak/components/StatusCard/index.vue): the target author first,
	 * then everyone else mentioned except the current user.
	 */
	function buildReplyMentions(targetStatus: Entity.Status): string[] {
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

	function onReplyClick() {
		if (onreply) {
			onreply(target);
			return;
		}
		replyTarget = target;
		replyOpen = true;
	}

	async function toggleFavourite() {
		if (actionBusy) return;
		actionBusy = 'favourite';
		const prev = { favourited, count: favouritesCount };
		favOverrides = { favourited: !prev.favourited, count: prev.count + (prev.favourited ? -1 : 1) };
		try {
			const updated = prev.favourited
				? await unfavouriteStatus(target.id)
				: await favouriteStatus(target.id);
			favOverrides = { favourited: Boolean(updated.favourited), count: updated.favourites_count };
		} catch {
			favOverrides = prev;
		} finally {
			actionBusy = null;
		}
	}

	async function toggleReblog() {
		if (actionBusy || !canBoost) return;
		actionBusy = 'reblog';
		const prev = { reblogged, count: reblogsCount };
		reblogOverrides = { reblogged: !prev.reblogged, count: prev.count + (prev.reblogged ? -1 : 1) };
		try {
			const updated = prev.reblogged
				? await unreblogStatus(target.id)
				: await reblogStatus(target.id);
			reblogOverrides = { reblogged: Boolean(updated.reblogged), count: updated.reblogs_count };
		} catch {
			reblogOverrides = prev;
		} finally {
			actionBusy = null;
		}
	}

	async function copyLink() {
		const url = target.url ?? target.uri;
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			window.setTimeout(() => (copied = false), 2000);
		} catch {
			// Clipboard unavailable (e.g. non-secure context), ignore silently.
		}
	}

	function onCardClick(event: MouseEvent) {
		if (!navigable) return;
		// Never navigate when the click landed on a link, button, or other
		// interactive element (avatar, name, action bar, spoiler toggle,
		// sensitive cover, link preview, media controls).
		const el = event.target as HTMLElement | null;
		if (el?.closest('a, button, [data-no-nav]')) return;
		void goto(detailHref);
	}

	function onCardKeydown(event: KeyboardEvent) {
		if (!navigable) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			const el = event.target as HTMLElement | null;
			if (el?.closest('a, button, [data-no-nav]')) return;
			void goto(detailHref);
		}
	}

	function onLinkPreviewClick(event: Event) {
		event.stopPropagation();
		if (target.card?.url) window.open(target.card.url, '_blank', 'noopener');
	}

	function revealSensitive(event: Event) {
		event.stopPropagation();
		sensitiveRevealed = true;
	}

	function mediaAspect(media: Entity.Attachment): string | null {
		const original = media.meta?.original;
		if (media.type === 'image' && original?.aspect) return String(original.aspect);
		if ((media.type === 'gifv' || media.type === 'video') && original?.width && original?.height) {
			return `${original.width} / ${original.height}`;
		}
		return null;
	}

	const showSensitiveCover = $derived(target.sensitive && !sensitiveRevealed);
	const showContent = $derived(!target.spoiler_text || spoilerRevealed);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -- the card is only
     interactive (role/tabindex) when `navigable`; static analysis can't
     resolve the conditional, so the guard is intentional. -->
<div
	class="status-card dialog-theme-bg-color"
	class:navigable
	role={navigable ? 'button' : undefined}
	tabindex={navigable ? 0 : undefined}
	aria-label={navigable ? $t(I18nTags.statusCard.open_status_detail) : undefined}
	onclick={onCardClick}
	onkeydown={onCardKeydown}
>
	{#if isReblog}
		<div class="boosted secondary-read-text-color">{$t(I18nTags.statusCard.boosted)}</div>
	{/if}

	<header class="status-header">
		<a class="avatar-link" href={profileHref}>
			<img class="avatar" src={avatar} alt="" />
		</a>
		<div class="status-meta">
			<a class="display-name" href={profileHref}>{@html displayName}</a>
			<a class="acct" href={profileHref}>@{acct}</a>
		</div>
		<time class="created-at secondary-read-text-color" datetime={target.created_at} title={fullDate}>
			{createdAt}
		</time>
	</header>

	{#if target.spoiler_text}
		<div class="spoiler">
			<span class="spoiler-text">{@html spoilerText}</span>
			<button class="spoiler-toggle secondary-theme-text-color" type="button" onclick={() => (spoilerRevealed = !spoilerRevealed)}>
				{$t(spoilerRevealed ? I18nTags.statusCard.hide_content_now : I18nTags.statusCard.show_content_now)}
			</button>
		</div>
	{/if}

	{#if target.content && showContent}
		<div class="content">{@html content}</div>
	{/if}

	{#if hasCard}
		<div class="link-preview" data-no-nav onclick={onLinkPreviewClick} role="link" tabindex="0"
			onkeydown={(e) => {
				if (e.key === 'Enter') onLinkPreviewClick(e);
			}}
			title={target.card?.url}
		>
			{#if target.card?.image}
				<img class="preview-image" src={target.card.image} alt="" loading="lazy" />
			{/if}
			<div class="preview-text">
				{#if target.card?.title}
					<div class="preview-title">{target.card.title}</div>
				{/if}
				{#if target.card?.description}
					<div class="preview-description secondary-read-text-color">{target.card.description}</div>
				{/if}
				<div class="preview-url secondary-read-text-color">{target.card?.url}</div>
			</div>
		</div>
	{/if}

	{#if mediaList.length > 0}
		<div
			class="media media-{mediaCount}"
			class:multi={mediaCount > 1}
			class:sensitive-hidden={showSensitiveCover}
		>
			{#if showSensitiveCover}
				<div class="sensitive-cover" data-no-nav role="button" tabindex="0"
					onclick={revealSensitive}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							revealSensitive(e);
						}
					}}
				>
					{$t(I18nTags.statusCard.sensitive_content_click_to_view)}
				</div>
			{/if}
			{#each mediaList as media (media.id)}
				{#if media.type === 'image'}
					<img
						class="media-item"
						class:single={mediaCount === 1}
						src={media.url}
						alt={media.description ?? ''}
						loading="lazy"
						style:aspect-ratio={mediaCount === 1 ? mediaAspect(media) : undefined}
					/>
				{:else if media.type === 'gifv' || media.type === 'video'}
					<video
						class="media-item"
						class:single={mediaCount === 1}
						src={media.url}
						controls
						playsinline
						loop={media.type === 'gifv'}
						muted={media.type === 'gifv'}
						preload="metadata"
						style:aspect-ratio={mediaCount === 1 ? (mediaAspect(media) ?? '16 / 9') : undefined}
					>
						<track kind="captions" />
					</video>
				{:else if media.type === 'audio'}
					<audio class="media-item" class:single={mediaCount === 1} src={media.url} controls preload="metadata"></audio>
				{/if}
			{/each}
		</div>
	{/if}

	<footer class="action-bar">
		<div class="action-btn-group">
			<button
				class="circle-btn"
				type="button"
				aria-label={$t(I18nTags.statusCard.reply)}
				title={$t(I18nTags.statusCard.reply)}
				onclick={onReplyClick}
			>
				<span class="material-icons">reply</span>
			</button>
			{#if target.replies_count > 0}
				<span class="count secondary-read-text-color">{formatCompactNumber(target.replies_count)}</span>
			{/if}
		</div>

		{#if canBoost}
			<div class="action-btn-group">
				<button
					class="circle-btn"
					class:primary-theme-bg-color={reblogged}
					type="button"
					aria-label={boostLabel}
					title={boostLabel}
					disabled={actionBusy !== null}
					onclick={toggleReblog}
				>
					<span class="material-icons">{reblogged ? 'repeat' : 'repeat'}</span>
				</button>
				{#if reblogsCount > 0}
					<span class="count secondary-read-text-color">{formatCompactNumber(reblogsCount)}</span>
				{/if}
			</div>
		{/if}

		<div class="action-btn-group">
			<button
				class="circle-btn"
				class:primary-theme-bg-color={favourited}
				type="button"
				aria-label={favouriteLabel}
				title={favouriteLabel}
				disabled={actionBusy !== null}
				onclick={toggleFavourite}
			>
				<span class="material-icons">{favourited ? 'star' : 'star_border'}</span>
			</button>
			{#if favouritesCount > 0}
				<span class="count secondary-read-text-color">{formatCompactNumber(favouritesCount)}</span>
			{/if}
		</div>

		<div class="action-btn-group">
			<button class="circle-btn" type="button" aria-label={copyLinkLabel} title={copyLinkLabel} onclick={copyLink}>
				<span class="material-icons">{copied ? 'check' : 'link'}</span>
			</button>
			{#if copied}
				<span class="count copied secondary-read-text-color">{copiedLabel}</span>
			{/if}
		</div>
	</footer>
</div>

<ComposeDialog
	open={replyOpen}
	in_reply_to_id={replyTarget?.id}
	presetMentions={replyTarget ? buildReplyMentions(replyTarget) : []}
	onclose={() => (replyOpen = false)}
/>

<style>
	.status-card {
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		margin-bottom: 12px;
		overflow: hidden;
	}

	.status-card.navigable {
		cursor: pointer;
	}

	.boosted {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		padding: 12px 16px 0;
	}

	.status-header {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 16px 16px 8px;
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

	.status-meta {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.display-name {
		font-weight: 600;
		line-height: 1.2;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.display-name:hover {
		text-decoration: none;
	}

	.acct {
		font-size: 0.85rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.acct:hover {
		text-decoration: none;
	}

	.created-at {
		font-size: 0.85rem;
		flex-shrink: 0;
	}

	.spoiler {
		padding: 0 16px 8px;
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.spoiler-text {
		font-weight: 600;
	}

	.spoiler-toggle {
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 13px;
	}

	.content {
		padding: 0 16px 16px;
		word-wrap: break-word;
		white-space: pre-wrap;
		color: var(--text);
	}
	.content :global(a) {
		color: var(--secondary);
	}
	.content :global(p) {
		margin: 0 0 10px 0;
	}
	.content :global(p:last-child) {
		margin-bottom: 0;
	}

	/* ---- link preview (the old network horizontal card) ---- */
	.link-preview {
		display: flex;
		align-items: center;
		margin: 0 16px 16px;
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 2px;
		overflow: hidden;
		cursor: pointer;
	}

	.link-preview:hover {
		background: var(--background);
	}

	.preview-image {
		width: 110px;
		height: 110px;
		flex-shrink: 0;
		object-fit: cover;
	}

	.preview-text {
		min-width: 0;
		padding: 12px 16px;
	}

	.preview-title {
		font-weight: 600;
		font-size: 15px;
		line-height: 1.3;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
		display: -webkit-box;
	}

	.preview-description {
		font-size: 13px;
		line-height: 1.35;
		margin-top: 4px;
		overflow: hidden;
		text-overflow: ellipsis;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
		display: -webkit-box;
	}

	.preview-url {
		font-size: 12px;
		margin-top: 6px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* ---- media panel ---- */
	.media {
		position: relative;
	}

	.media.multi {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 2px;
		background: var(--border-color);
	}

	.media-3 .media-item:first-child {
		grid-column: 1 / -1;
		aspect-ratio: 16 / 9;
	}

	.media-item {
		display: block;
		width: 100%;
		max-width: 100%;
	}

	img.media-item,
	video.media-item {
		background: var(--background);
	}

	img.media-item.single {
		height: auto;
	}

	.media.multi .media-item {
		width: 100%;
		height: 100%;
		aspect-ratio: 1 / 1;
		object-fit: cover;
	}

	audio.media-item {
		padding: 8px 16px;
	}

	.media.sensitive-hidden .media-item {
		filter: blur(18px);
	}

	.sensitive-cover {
		position: absolute;
		inset: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, 0.45);
		color: #fff;
		font-weight: 600;
		text-align: center;
		padding: 16px;
		cursor: pointer;
	}

	/* ---- action bar (the old network footer feel) ---- */
	.action-bar {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 8px;
		padding: 8px 12px;
		border-top: 1px solid var(--border-color, #e0e0e0);
		background: var(--background);
	}

	.action-btn-group {
		display: flex;
		align-items: center;
	}

	.action-btn-group :global(.circle-btn) {
		margin: 0;
		background: none;
	}

	.action-btn-group :global(.circle-btn:hover) {
		background: rgba(0, 0, 0, 0.05);
		box-shadow: none;
	}

	.action-btn-group :global(.circle-btn:disabled) {
		opacity: 0.5;
		cursor: default;
	}

	.action-btn-group :global(.circle-btn.primary-theme-bg-color) {
		background-color: var(--primary);
	}

	.action-btn-group :global(.circle-btn.primary-theme-bg-color:hover) {
		background-color: var(--primary);
	}

	.count {
		margin-left: 4px;
		font-size: 13px;
	}

	.count.copied {
		font-size: 12px;
	}
</style>