<script lang="ts">
	import type { Entity } from 'megalodon';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { sanitizeHtml } from '$lib/sanitize';
	import { computeHashtagBar } from '$lib/hashtagBar';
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
	const isOwnPost = $derived($auth.currentUserAccount?.id === target.account.id);

	const displayName = $derived(sanitizeHtml(target.account.display_name || target.account.username));
	const spoilerText = $derived(sanitizeHtml(target.spoiler_text));

	// Compute hashtag bar: strip last-line-only hashtags from content, collect bar tags.
	// Uses DOM APIs → must run in browser only. Falls back to raw content on server.
	const hashtagBar = $derived.by(() => {
		if (!browser) return { cleanContent: sanitizeHtml(target.content), barTags: [] };
		const sanitized = sanitizeHtml(target.content);
		return computeHashtagBar(sanitized, target.tags, target.media_attachments.length > 0);
	});
	const content = $derived(hashtagBar.cleanContent);
	const barTags = $derived(hashtagBar.barTags);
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
	let bookmarked = $state(Boolean(target.bookmarked));

	// --- flip state (hashtag bandage → carousel) ---
	let flipped = $state(false);
	let altFlipped = $state(false);
	let altText = $state('');

	// --- inline comment expand state ---
	let commentExpanded = $state(false);
	let commentText = $state('');
	let commentPosting = $state(false);
	let commentsExpanded = $state(false);
	let menuOpen = $state(false);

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

	// Bandage: most trending tag (or first if available)
	const tags = $derived(target.tags.map((t) => t.name));
	const bandageTag = $derived(tags[0] ?? null);

	// Hashtags row below image: barTags computed by computeHashtagBar (strips last-line-only hashtags)

	// Visibility label
	const visibilityLabel = $derived(
		target.visibility === 'public' ? 'Shared publicly' :
		target.visibility === 'unlisted' ? 'Shared quietly' :
		target.visibility === 'private' ? 'Shared with followers' :
		target.visibility === 'direct' ? 'Shared with mentioned' :
		target.visibility
	);

	// Flip handlers
	function flipToHashtag() {
		flipped = true;
		altFlipped = false;
	}

	function flipToAlt(event: Event, description: string) {
		event.stopPropagation();
		altText = description;
		altFlipped = true;
		flipped = false;
	}

	function flipBack() {
		flipped = false;
		altFlipped = false;
	}

	function toggleBookmark() {
		bookmarked = !bookmarked;
		// TODO: wire to API POST /api/v1/statuses/:id/bookmark / unfavourite
	}

	// --- Menu actions (PostAnatomy §1) ---

	function toggleMenu(e: Event) {
		e.stopPropagation();
		menuOpen = !menuOpen;
	}

	function closeMenu() {
		menuOpen = false;
	}

	function menuAction(action: string) {
		closeMenu();
		switch (action) {
			case 'edit':
				// TODO: open edit dialog
				break;
			case 'delete':
				// TODO: confirm + DELETE /api/v1/statuses/:id
				break;
			case 'mute':
				// TODO: POST /api/v1/statuses/:id/mute
				break;
			case 'block':
				// TODO: POST /api/v1/accounts/:id/block
				break;
			case 'report':
				// TODO: open report dialog
				break;
		}
	}

	// Close menu on outside click
	function onMenuOutsideClick(e: MouseEvent) {
		if (menuOpen && !(e.target as HTMLElement)?.closest('.menu-wrap')) {
			closeMenu();
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -- the card is only
     interactive (role/tabindex) when `navigable`; static analysis can't
     resolve the conditional, so the guard is intentional. -->
<div class="perspective">
<div
	class="flip-inner"
	class:flipped={flipped || altFlipped}
>
<!-- FRONT face: the card -->
<div
	class="status-card dialog-theme-bg-color flip-face flip-front"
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
			<div class="sub-meta">
				<span class="visibility">{visibilityLabel}</span>
				<span class="time-sep">·</span>
				<time class="created-at secondary-read-text-color" datetime={target.created_at} title={fullDate}>
					{createdAt}
				</time>
			</div>
		</div>
		<div class="menu-wrap">
			<button class="menu-btn" type="button" aria-label="More options" onclick={toggleMenu}>
				<span class="material-symbols-outlined menu-icon">more_horiz</span>
			</button>
			{#if menuOpen}
				<div class="menu-dropdown" role="menu">
					{#if isOwnPost}
						<button class="menu-item" type="button" role="menuitem" onclick={() => menuAction('edit')}>
							<span class="material-symbols-outlined menu-item-icon">edit</span> Edit
						</button>
						<button class="menu-item menu-item-danger" type="button" role="menuitem" onclick={() => menuAction('delete')}>
							<span class="material-symbols-outlined menu-item-icon">delete</span> Delete
						</button>
					{:else}
						<button class="menu-item" type="button" role="menuitem" onclick={() => menuAction('mute')}>
							<span class="material-symbols-outlined menu-item-icon">volume_off</span> Mute
						</button>
						<button class="menu-item" type="button" role="menuitem" onclick={() => menuAction('block')}>
							<span class="material-symbols-outlined menu-item-icon">block</span> Block
						</button>
						<button class="menu-item" type="button" role="menuitem" onclick={() => menuAction('report')}>
							<span class="material-symbols-outlined menu-item-icon">flag</span> Report
						</button>
					{/if}
				</div>
			{/if}
		</div>
		{#if bandageTag}
			<a class="bandage" href={`/tags/${encodeURIComponent(bandageTag)}`} title={`#${bandageTag}`}
				onclick={(e) => e.stopPropagation()}
			>
				#{bandageTag}
			</a>
		{/if}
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
					<div class="media-item-wrap">
						<img
							class="media-item"
							class:single={mediaCount === 1}
							src={media.url}
							alt={media.description ?? ''}
							loading="lazy"
							style:aspect-ratio={mediaCount === 1 ? mediaAspect(media) : undefined}
						/>
						{#if media.description}
							<span
								class="alt-badge"
								title={media.description}
								onclick={(e) => flipToAlt(e, media.description ?? '')}
								role="button"
								tabindex="0"
								onkeydown={(e) => { if (e.key === 'Enter') flipToAlt(e, media.description ?? ''); }}
							>
								Alt
							</span>
						{/if}
					</div>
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

	{#if barTags.length > 0}
		<div class="hashtags-row">
			{#each barTags as tag (tag)}
				<a class="hashtag-pill" href={`/tags/${encodeURIComponent(tag)}`}>#{tag}</a>
			{/each}
		</div>
	{/if}

	<footer class="action-bar">
		<!-- +1 (favourite): own fave = red bg white text, others = white bg dark text -->
		<button
			class="action-btn plus-one"
			class:faved={favourited}
			type="button"
			disabled={actionBusy !== null}
			onclick={toggleFavourite}
		>
			<span class="plus-label">+{favouritesCount || 1}</span>
		</button>

		<!-- Repost -->
		{#if canBoost}
			<button
				class="action-btn repost-btn"
				class:boosted={reblogged}
				type="button"
				disabled={actionBusy !== null}
				onclick={toggleReblog}
			>
				<span class="material-symbols-outlined action-icon">repeat</span>
			</button>
		{/if}

		<!-- Add a comment inline (fill & expand per PostAnatomy.md §5) -->
		<div class="comment-inline">
			{#if commentExpanded}
				<div class="comment-expanded">
					<textarea
						class="comment-textarea"
						placeholder="Add a comment..."
						bind:value={commentText}
						onclick={(e) => e.stopPropagation()}
						onkeydown={(e) => e.stopPropagation()}
					></textarea>
					<div class="comment-actions">
						<button class="comment-post-btn" type="button" disabled={!commentText.trim() || commentPosting}>Post comment</button>
						<button class="comment-cancel-btn" type="button" onclick={(e) => { e.stopPropagation(); commentExpanded = false; commentText = ''; }}>Cancel</button>
					</div>
				</div>
			{:else}
				<input
					class="comment-input"
					type="text"
					placeholder="Add a comment..."
					onfocus={(e) => { e.stopPropagation(); commentExpanded = true; }}
					onclick={(e) => e.stopPropagation()}
					readonly
				/>
			{/if}
		</div>

		<!-- Bookmark far right -->
		<button
			class="action-btn bookmark-btn"
			class:bookmarked
			type="button"
			onclick={(e) => { e.stopPropagation(); toggleBookmark(); }}
		>
			<span class="material-symbols-outlined action-icon">
				{bookmarked ? 'bookmark' : 'bookmark_border'}
			</span>
		</button>
	</footer>

	<!-- Comments summary (PostAnatomy §6), bg #f8f8f8, replies_count + facepile -->
	{#if target.replies_count > 0}
		<div class="comments-summary">
			<div class="comments-header">
				<button
					class="comments-toggle"
					type="button"
					onclick={(e) => { e.stopPropagation(); commentsExpanded = !commentsExpanded; }}
				>
					<span class="comments-count">{target.replies_count} comments</span>
					<span class="material-symbols-outlined comments-expand-icon">
						{commentsExpanded ? 'expand_less' : 'expand_more'}
					</span>
				</button>
				<!-- Facepile: up to 5 small avatars from context.descendants (TODO: fetch context) -->
				<div class="facepile">
					<!-- Placeholder: avatars will be populated when context data is available -->
				</div>
			</div>
			<!-- 1-3 recent comments (TODO: fetch context.descendants) -->
			{#if commentsExpanded}
				<div class="comments-preview">
					<p class="comments-hint">Loading comments...</p>
				</div>
			{/if}
		</div>
	{/if}
</div>
<!-- BACK face: alt text or hashtag carousel -->
{#if altFlipped}
	<div class="flip-face flip-back dialog-theme-bg-color">
		<div class="alt-back-header">
			<span class="alt-back-label">Alt text</span>
			<button class="alt-back-close" type="button" onclick={flipBack} aria-label="Close">
				<span class="material-symbols-outlined">close</span>
			</button>
		</div>
		<div class="alt-back-content">{altText}</div>
	</div>
{:else if flipped && bandageTag}
	<div class="flip-face flip-back dialog-theme-bg-color">
		<div class="hashtag-back-header">
			<button class="hashtag-back-close" type="button" onclick={flipBack} aria-label="Close">
				<span class="material-symbols-outlined">close</span>
			</button>
			<a class="hashtag-back-title" href={`/tags/${encodeURIComponent(bandageTag)}`}>#{bandageTag}</a>
			<div class="hashtag-back-related">
				Also related: <a href={`/tags/${encodeURIComponent(bandageTag)}`}>#More</a>
			</div>
		</div>
		<div class="hashtag-back-post">
			<p class="hashtag-back-hint">Tag timeline for #{bandageTag}</p>
		</div>
	</div>
{/if}
</div>
</div>

<ComposeDialog
	open={replyOpen}
	in_reply_to_id={replyTarget?.id}
	presetMentions={replyTarget ? buildReplyMentions(replyTarget) : []}
	onclose={() => (replyOpen = false)}
/>

<style>
	/* ---- flip perspective (from Ref/mocks/stream/thread.html) ---- */
	.perspective {
		perspective: 1200px;
	}
	.flip-inner {
		position: relative;
		transform-style: preserve-3d;
		transition: transform 620ms cubic-bezier(0.2, 0, 0, 1);
	}
	.flip-inner.flipped {
		transform: rotateY(180deg);
	}
	.flip-face {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
	}
	.flip-front {
		transform: rotateY(0deg);
		position: relative;
	}
	.flip-back {
		transform: rotateY(180deg);
	}

	/* ---- stream card tokens ---- */
	.status-card {
		background: #fff;
		border: 1px solid #e5e5e5;
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		transition: box-shadow 0.2s;
		overflow: hidden;
	}
	.status-card:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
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

	/* ---- header ---- */
	.status-header {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 16px 16px 12px;
		position: relative;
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
		flex: 1;
		min-width: 0;
	}

	.display-name {
		font-size: 13px;
		font-weight: 700;
		line-height: 20px;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.display-name:hover {
		text-decoration: none;
	}

	.sub-meta {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 2px;
	}
	.visibility {
		font-size: 12px;
		color: #727785;
	}
	.time-sep {
		font-size: 12px;
		color: #727785;
	}
	.created-at {
		font-size: 12px;
		flex-shrink: 0;
		white-space: nowrap;
	}

	.menu-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: none;
		background: transparent;
		border-radius: 50%;
		cursor: pointer;
		color: #727785;
		transition: background 0.16s;
		flex-shrink: 0;
	}
	.menu-btn:hover {
		background: #f1f3f4;
	}
	.menu-icon {
		font-size: 18px;
	}

	/* ---- bandage (hashtag top-right) ---- */
	.bandage {
		position: absolute;
		top: 12px;
		right: -1px;
		background: #f1f3f4;
		color: #5f6368;
		font-size: 12px;
		font-weight: 500;
		letter-spacing: 0.01em;
		padding: 2px 10px 3px 10px;
		border: 1px solid #dadce0;
		border-right: none;
		border-radius: 2px 0 0 2px;
		cursor: pointer;
		text-decoration: none;
		line-height: 16px;
		transition: background 0.16s, color 0.16s, border-color 0.16s;
	}
	.bandage:hover {
		background: #4285f4;
		color: #fff;
		border-color: #4285f4;
		text-decoration: none;
	}

	/* ---- spoiler ---- */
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

	/* ---- content ---- */
	.content {
		padding: 0 16px 12px;
		font-size: 13px;
		line-height: 20px;
		word-wrap: break-word;
		white-space: pre-wrap;
		color: var(--text);
	}
	.content :global(a) {
		color: #1a73e8;
	}
	.content :global(a:hover) {
		text-decoration: underline;
	}
	.content :global(p) {
		margin: 0 0 10px 0;
	}
	.content :global(p:last-child) {
		margin-bottom: 0;
	}

	/* ---- hashtags row below image (PostAnatomy.md §4) ---- */
	.hashtags-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 8px 16px;
	}
	.hashtag-pill {
		font-size: 12px;
		color: #1a73e8;
		text-decoration: none;
	}
	.hashtag-pill:hover {
		text-decoration: underline;
	}

	/* ---- link preview ---- */
	.link-preview {
		display: flex;
		align-items: center;
		margin: 0 16px 16px;
		border: 1px solid #e5e5e5;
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
		background: #e5e5e5;
	}

	.media-3 .media-item:first-child {
		grid-column: 1 / -1;
		aspect-ratio: 16 / 9;
	}

	.media-item-wrap {
		position: relative;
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

	/* ---- alt badge (black/50 11px top-left) ---- */
	.alt-badge {
		position: absolute;
		top: 8px;
		left: 8px;
		background: rgba(0, 0, 0, 0.5);
		color: #fff;
		font-size: 11px;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: 2px;
		z-index: 2;
		cursor: pointer;
		transition: background 0.16s;
	}
	.alt-badge:hover {
		background: rgba(0, 0, 0, 0.7);
	}

	/* ---- action bar (2013-style: +1 / repost / comment / bookmark) ---- */
	.action-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
		border-top: 1px solid #e5e5e5;
		background: #fff;
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 12px;
		border: 1px solid #e5e5e5;
		border-radius: 2px;
		background: #f8f8f8;
		font-size: 12px;
		font-weight: 700;
		font-family: inherit;
		cursor: pointer;
		transition: background 0.16s, border-color 0.16s;
		white-space: nowrap;
	}
	.action-btn:hover {
		background: #fff;
	}
	.action-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.action-icon {
		font-size: 16px;
	}

	/* +1: own fave = red bg white text, others = white bg dark text */
	.plus-one.faved {
		background: #db4437;
		border-color: #db4437;
		color: #fff;
	}
	.plus-one.faved .plus-label {
		color: #fff;
	}
	.plus-one {
		color: #5f6368;
	}

	/* Repost: boosted state */
	.repost-btn.boosted {
		background: #e6f4ea;
		border-color: #34a853;
		color: #34a853;
	}

	/* Inline comment: flex-1, fill & expand (PostAnatomy.md §5) */
	.comment-inline {
		flex: 1;
		min-width: 0;
	}
	.comment-input {
		width: 100%;
		padding: 6px 8px;
		border: 1px solid #c2c6d5;
		border-radius: 2px;
		background: #fff;
		font-size: 12px;
		font-family: inherit;
		color: #727785;
		outline: none;
		cursor: text;
		transition: border-color 0.16s;
	}
	.comment-input::placeholder {
		color: #727785;
	}
	.comment-input:focus {
		border-color: #4285f4;
	}

	.comment-expanded {
		border: 1px solid #4285f4;
		border-radius: 2px;
		background: #fff;
	}
	.comment-textarea {
		display: block;
		width: 100%;
		min-height: 60px;
		border: none;
		padding: 8px;
		font-size: 13px;
		font-family: 'Roboto Flex', sans-serif;
		color: #1b1c1c;
		resize: vertical;
		outline: none;
		background: transparent;
	}
	.comment-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		border-top: 1px solid #e5e5e5;
	}
	.comment-post-btn {
		background: #0f9d58;
		color: #fff;
		border: none;
		border-radius: 2px;
		padding: 4px 12px;
		font-size: 12px;
		font-weight: 600;
		font-family: 'Roboto Flex', sans-serif;
		cursor: pointer;
	}
	.comment-post-btn:hover:not(:disabled) {
		background: #0b8043;
	}
	.comment-post-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.comment-cancel-btn {
		background: none;
		border: none;
		color: #727785;
		font-size: 12px;
		font-family: 'Roboto Flex', sans-serif;
		cursor: pointer;
		padding: 4px 8px;
	}
	.comment-cancel-btn:hover {
		color: #1b1c1c;
	}

	/* Bookmark far right */
	.bookmark-btn.bookmarked {
		background: #e8f0fe;
		border-color: #4285f4;
		color: #4285f4;
	}

	/* ---- comments summary (PostAnatomy §6) ---- */
	.comments-summary {
		background: #f8f8f8;
		border-top: 1px solid #e5e5e5;
	}
	.comments-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
	}
	.comments-toggle {
		display: flex;
		align-items: center;
		gap: 4px;
		border: none;
		background: none;
		font-size: 12px;
		font-family: inherit;
		color: #5f6368;
		cursor: pointer;
		padding: 0;
	}
	.comments-toggle:hover {
		color: #1a73e8;
	}
	.comments-count {
		font-weight: 600;
	}
	.comments-expand-icon {
		font-size: 18px;
		transition: transform 0.2s;
	}
	.facepile {
		display: flex;
		align-items: center;
	}
	.comments-preview {
		padding: 0 16px 12px;
	}
	.comments-hint {
		font-size: 12px;
		color: #727785;
		margin: 0;
	}

	/* ---- flip back faces ---- */
	.alt-back-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
		border-bottom: 1px solid #e5e5e5;
	}
	.alt-back-label {
		font-size: 13px;
		font-weight: 700;
		color: var(--text);
	}
	.alt-back-close {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border: none;
		background: #5f6368;
		border-radius: 50%;
		cursor: pointer;
		color: #fff;
		transition: background 0.16s;
	}
	.alt-back-close:hover {
		background: #3c4043;
	}
	.alt-back-content {
		padding: 16px;
		font-size: 13px;
		line-height: 20px;
		color: var(--text);
	}

	.hashtag-back-header {
		padding: 12px 16px;
		text-align: center;
		position: relative;
		border-bottom: 1px solid #e5e5e5;
	}
	.hashtag-back-close {
		position: absolute;
		top: -12px;
		right: -12px;
		width: 28px;
		height: 28px;
		border: none;
		background: #5f6368;
		border-radius: 50%;
		cursor: pointer;
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
		transition: background 0.16s;
	}
	.hashtag-back-close:hover {
		background: #3c4043;
	}
	.hashtag-back-title {
		font-size: 14px;
		font-weight: 500;
		color: #1a73e8;
		text-decoration: none;
	}
	.hashtag-back-title:hover {
		text-decoration: underline;
	}
	.hashtag-back-related {
		font-size: 11px;
		color: #727785;
		margin-top: 2px;
	}
	.hashtag-back-related a {
		color: #1a73e8;
		text-decoration: none;
	}
	.hashtag-back-related a:hover {
		text-decoration: underline;
	}
	.hashtag-back-post {
		padding: 16px;
	}
	.hashtag-back-hint {
		font-size: 13px;
		color: #727785;
		text-align: center;
	}
</style>