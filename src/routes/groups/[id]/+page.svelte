<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getAccount } from '$lib/api';
	import {
		getGroupTimeline,
		getGroupMembers,
		getMembership,
		joinGroup,
		leaveGroup,
		postToGroup,
		parseAcct,
		isLemmyPeer,
		getLemmyCommunityPosts,
		lemmyPostToStatus,
		type LemmySourcedStatus,
		homeServerHost
	} from '$lib/api/groups';
	import {
		resolvePeerTubeChannel,
		fetchChannelVideos,
		type PeerTubeChannel,
		type PeerTubeVideo
	} from '$lib/api/peertube';
	import { sanitizeHtml } from '$lib/sanitize';
	import { groupCoverGradient } from '$lib/colors';
	import { groups, rememberGroup, forgetGroup } from '$lib/stores/groups';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import VideoGrid from '$lib/components/VideoGrid.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	// The group actor's account id (the browse page navigates here with it).
	const groupId = $derived(page.params.id ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let account = $state<Entity.Account | null>(null);
	let statuses = $state<Entity.Status[]>([]);
	let members = $state<Entity.Account[]>([]);
	let membership = $state<Entity.Relationship | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	// PeerTube-backed channel state (issue #73). A non-null `channel` switches
	// the feed column from the generic post feed to a video grid.
	let channel = $state<PeerTubeChannel | null>(null);
	let videos = $state<PeerTubeVideo[]>([]);
	let videosLoading = $state(false);
	let videosError = $state<string | null>(null);
	let videosHasMore = $state(false);
	/** Raw videos consumed from the API, so paging stays aligned to `start`. */
	let videosFetched = $state(0);

	// join/leave
	let toggling = $state(false);
	let actionError = $state<string | null>(null);

	// post to the group (mention composer)
	let draft = $state('');
	let posting = $state(false);
	let postError = $state<string | null>(null);

	// left-rail affordances: community filter + in-place members expand
	// (`See all` has no members-list route to go to, see the Build comment).
	let communityQuery = $state('');
	let membersExpanded = $state(false);

	// Lemmy peer enrichment (issue #57, read-only): when the outbox is
	// empty, the branch feeds the same `statuses` array from the
	// community's own Lemmy API. `lemmyCursor` is a Lemmy `next_page`
	// cursor, never interleaved with Mastodon `max_id`.
	let lemmyBranch = $state(false);
	let lemmyCursor = $state<string | null>(null);
	let lemmyDomain = $state('');
	let lemmyName = $state('');
	let lemmyLoadingMore = $state(false);

	const isJoined = $derived(Boolean(membership?.following));
	const displayName = $derived(account ? sanitizeHtml(account.display_name || account.username) : '');
	const seedName = $derived(account ? account.display_name || account.username || account.acct : '');

	/**
	 * Where "back" goes. `/groups` is no longer Discover, so this cannot be a
	 * constant any more: a group you have joined is listed in My groups, and one
	 * you are only reading was found through Suggested. Sending an unjoined
	 * group back to the user's (possibly empty) own list would be a dead end.
	 *
	 * The id is captured into a `const` first: `account` is a `let … | null`
	 * binding, so narrowing it with `account &&` does not survive into the
	 * arrow closure and svelte-check reports `account` as possibly `null`.
	 */
	const accountId = $derived(account?.id ?? '');
	const isKnownGroup = $derived(
		Boolean(accountId) && $groups.some((group) => group.id === accountId)
	);
	const backHref = $derived(isKnownGroup ? '/groups' : '/groups/suggested');

	/** First genuinely-known (> 0) count; `0`/undefined mean "unknown". */
	function firstPositive(...values: Array<number | undefined>): number | null {
		for (const value of values) {
			if (typeof value === 'number' && value > 0) return value;
		}
		return null;
	}

	const memberCount = $derived(firstPositive(account?.followers_count));
	const memberLabel = $derived(
		memberCount !== null
			? $t(
					memberCount === 1 ? I18nTags.groups.member_one : I18nTags.groups.member_many,
					{ count: memberCount }
				)
			: null
	);

	const coverUrl = $derived(account?.header || account?.header_static || '');
	const coverStyle = $derived(
		coverUrl
			? `background-image:url(${JSON.stringify(coverUrl)});`
			: `background-image:${groupCoverGradient(seedName || groupId)};`
	);

	const noteHtml = $derived(account ? sanitizeHtml(account.note || '') : '');
	const hasNote = $derived(account ? account.note.replace(/<[^>]*>/g, '').trim().length > 0 : false);

	/** Strip tags for the client-side text filter, never rendered as HTML. */
	function plainText(html: string): string {
		return html
			.replace(/<br\s*\/?>/gi, ' ')
			.replace(/<\/p>/gi, ' ')
			.replace(/<[^>]*>/g, '')
			.replace(/&amp;/g, '&')
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'")
			.toLowerCase();
	}

	const communityFilter = $derived(communityQuery.trim().toLowerCase());

	// Honest client-side filter over the already-loaded outbox (same
	// derived-filter pattern as `/groups`): name, handle, text, spoiler,
	// hashtags. No server query, the Fediverse has no group search endpoint.
	const visibleStatuses = $derived(
		communityFilter
			? statuses.filter((status) => {
					const haystack = [
						status.account.display_name,
						status.account.acct,
						status.account.username,
						plainText(status.content),
						plainText(status.spoiler_text || ''),
						...status.tags.map((tag) => tag.name.toLowerCase())
					].join(' ');
					return haystack.toLowerCase().includes(communityFilter);
				})
			: statuses
	);

	const membersHeadingCount = $derived(firstPositive(account?.followers_count, members.length));
	const visibleMembers = $derived(membersExpanded ? members : members.slice(0, 12));

	$effect(() => {
		if (!browser || !isAuthenticated || !groupId) return;

		let cancelled = false;
		loading = true;
		error = null;
		account = null;
		statuses = [];
		members = [];
		membership = null;
		communityQuery = '';
		membersExpanded = false;
		lemmyBranch = false;
		lemmyCursor = null;
		lemmyDomain = '';
		lemmyName = '';
		lemmyLoadingMore = false;
		channel = null;
		videos = [];
		videosError = null;
		videosHasMore = false;
		videosFetched = 0;

		(async () => {
			try {
				const group = await getAccount(groupId);
				if (cancelled) return;
				account = group;

				// Timeline / members / membership are best-effort on top of the
				// group itself, each fails closed so a single dead endpoint
				// cannot take the whole page down.
				const [posts, memberAccounts, rel] = await Promise.all([
					getGroupTimeline(group.id).catch(() => []),
					getGroupMembers(group.id).catch(() => []),
					getMembership(group.id).catch(() => null)
				]);
				if (cancelled) return;
				statuses = posts;
				members = memberAccounts;
				membership = rel;

				// PeerTube channel page (issue #73): classify the group and, when
				// its home instance is PeerTube, load the first page of videos.
				// Fail closed: a non-channel group, or an unreachable instance,
				// keeps the generic post feed.
				const channelInfo = await resolvePeerTubeChannel(
					group,
					homeServerHost($auth.mastodonServerUri)
				).catch(() => null);
				if (cancelled) return;
				if (channelInfo) {
					channel = channelInfo;
					videosLoading = true;
					try {
						const page = await fetchChannelVideos(channelInfo);
						if (!cancelled) {
							videos = page.videos;
							videosFetched = page.fetched;
							videosHasMore = page.hasMore;
						}
					} catch (err: unknown) {
						if (!cancelled) {
							videosError =
								err instanceof Error
									? err.message
									: translateCurrent(I18nTags.groups.channel_error);
						}
					} finally {
						if (!cancelled) videosLoading = false;
					}
				}

				// Cold Lemmy communities read empty from the home server, so
				// enrich read-only from the peer's own API, fail-closed.
				if (!channelInfo && statuses.length === 0) {
					const { name, domain } = parseAcct(group.acct);
					if (domain) {
						try {
							if (await isLemmyPeer(domain)) {
								const result = await getLemmyCommunityPosts(name, domain);
								if (cancelled) return;
								const mapped = result.posts
									.map((view) => lemmyPostToStatus(view, domain))
									.filter((s): s is LemmySourcedStatus => s !== null);
								if (mapped.length > 0) {
									statuses = mapped;
									lemmyBranch = true;
									lemmyCursor = result.nextPage;
									lemmyDomain = domain;
									lemmyName = name;
								}
							}
						} catch {
							// peer unreachable / locked CORS / non-Lemmy actor:
							// keep the existing empty state below.
						}
					}
				}
			} catch (err: unknown) {
				if (cancelled) return;
				error =
					err instanceof Error
						? err.message
						: translateCurrent(I18nTags.groups.failed_to_load);
			} finally {
				if (!cancelled) loading = false;
			}
		})();
		return () => {
			cancelled = true;
		};
	});

	async function toggleJoin(): Promise<void> {
		if (!account || toggling) return;
		toggling = true;
		actionError = null;
		try {
			membership = isJoined ? await leaveGroup(account.id) : await joinGroup(account.id);
			// Keep the `/groups` menubar tabs in sync: a joined group appears,
			// a left one disappears (a locked group that answers `requested`
			// is not a membership yet, so it is not shown).
			if (membership.following) rememberGroup(account);
			else forgetGroup(account.id);
		} catch (err: unknown) {
			actionError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			toggling = false;
		}
	}

	/** Post to the group by mentioning `@group@domain` in a public post. */
	async function submitPost(): Promise<void> {
		if (!account || posting) return;
		const text = draft.trim();
		if (!text) return;
		posting = true;
		postError = null;
		try {
			const posted = await postToGroup(account, text);
			statuses = [posted, ...statuses];
			draft = '';
		} catch (err: unknown) {
			postError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			posting = false;
		}
	}

	/** Page older videos for a PeerTube channel, appending to the grid. */
	async function loadMoreVideos(): Promise<void> {
		if (!channel || videosLoading || !videosHasMore) return;
		videosLoading = true;
		videosError = null;
		try {
			const page = await fetchChannelVideos(channel, { start: videosFetched });
			videos = [...videos, ...page.videos];
			videosFetched += page.fetched;
			videosHasMore = page.hasMore;
		} catch (err: unknown) {
			videosError =
				err instanceof Error ? err.message : translateCurrent(I18nTags.groups.channel_error);
		} finally {
			videosLoading = false;
		}
	}

	function openMember(member: Entity.Account): void {
		void goto(`/accounts/${encodeURIComponent(member.acct)}`);
	}

	/** Lemmy-branch pagination only: appends via `next_page`, never `max_id`. */
	async function loadMoreLemmy(): Promise<void> {
		if (!lemmyBranch || !lemmyCursor || lemmyLoadingMore) return;
		lemmyLoadingMore = true;
		try {
			const result = await getLemmyCommunityPosts(lemmyName, lemmyDomain, {
				pageCursor: lemmyCursor
			});
			const mapped = result.posts
				.map((view) => lemmyPostToStatus(view, lemmyDomain))
				.filter((s): s is LemmySourcedStatus => s !== null);
			statuses = [...statuses, ...mapped];
			lemmyCursor = result.nextPage;
		} catch {
			// keep the posts already shown; the button stays for retry.
		} finally {
			lemmyLoadingMore = false;
		}
	}
</script>

<svelte:head>
	<title>
		{account ? `${account.display_name || account.username} - ${APP_NAME}` : `${$t(I18nTags.groups.title)} - ${APP_NAME}`}
	</title>
</svelte:head>

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.groups.sign_in)} />
	{:else if loading}
		<EmptyState tone="loading" title={$t(I18nTags.groups.loading)} />
	{:else if error && !account}
		<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
	{:else if account}
		<div class="group-layout" class:channel-layout={Boolean(channel)}>
			{#if !channel}
				<aside class="group-rail">
				<section class="rail-card card-surface">
					<div class="rail-topbar">
						<a
							class="back-link secondary-read-text-color"
							href={backHref}
							title={$t(I18nTags.groups.back_to_groups)}
						>
							<span class="material-symbols-outlined">arrow_back</span>
						</a>
					</div>
					<div class="rail-cover" style={coverStyle}>
						<span class="cover-overlay">
							<span class="material-symbols-outlined cover-globe" aria-hidden="true">public</span>
							{$t(I18nTags.groups.public_label)}
							{#if memberLabel}
								<span class="cover-dot" aria-hidden="true">·</span>
								{memberLabel}
							{/if}
						</span>
					</div>
					<div class="rail-identity">
						<img class="rail-avatar" src={account.avatar} alt="" />
						<h1 class="rail-title">{@html displayName}</h1>
						<span class="rail-acct secondary-read-text-color">@{account.acct}</span>
						{#if hasNote}
							<p class="rail-note secondary-read-text-color">{@html noteHtml}</p>
						{/if}
						<button
							class="primary-action area-groups-bg-color"
							type="button"
							disabled={toggling}
							onclick={() => void toggleJoin()}
						>
							{toggling
								? $t(I18nTags.groups.searching)
								: isJoined
									? $t(I18nTags.groups.leave_btn)
									: $t(I18nTags.groups.join_btn)}
						</button>
					</div>
				</section>

				<section class="rail-card card-surface">
					<div class="filter-row">
						<span class="material-symbols-outlined secondary-read-text-color" aria-hidden="true">search</span>
						<input
							class="filter-input"
							type="text"
							name="member_search"
							placeholder={$t(I18nTags.groups.search_community)}
							aria-label={$t(I18nTags.groups.search_community_aria)}
							bind:value={communityQuery}
						/>
					</div>
				</section>

				{#if members.length > 0}
					<section class="rail-card card-surface">
						<div class="members-head">
							<h2 class="section-title">
								{$t(I18nTags.groups.members_section)}{#if membersHeadingCount !== null}
									<span class="members-count secondary-read-text-color">({membersHeadingCount})</span>
								{/if}
							</h2>
							{#if members.length > 12}
								<button
									class="see-all"
									type="button"
									aria-expanded={membersExpanded}
									onclick={() => (membersExpanded = !membersExpanded)}
								>
									{membersExpanded
										? $t(I18nTags.groups.show_less)
										: $t(I18nTags.groups.see_all)}
								</button>
							{/if}
						</div>
						<div class="members-grid">
							{#each visibleMembers as member (member.id)}
								<button class="member-item" type="button" onclick={() => openMember(member)}>
									<img class="member-avatar" src={member.avatar} alt="" loading="lazy" />
									<span class="member-name primary-read-text-color">
										{sanitizeHtml(member.display_name || member.username)}
									</span>
									<span class="member-acct secondary-read-text-color">@{member.acct}</span>
								</button>
							{/each}
						</div>
					</section>
				{/if}
				</aside>
			{/if}

			<div class="group-feed">
				{#if channel}
					<section class="channel-header card-surface">
						<div class="channel-topbar">
							<a
								class="back-link secondary-read-text-color"
								href={backHref}
								title={$t(I18nTags.groups.back_to_groups)}
							>
								<span class="material-symbols-outlined">arrow_back</span>
							</a>
						</div>
						<div class="channel-cover" style={coverStyle}>
							<span class="cover-overlay">
								<span class="material-symbols-outlined cover-globe" aria-hidden="true">public</span>
								{$t(I18nTags.groups.public_label)}
								{#if memberLabel}
									<span class="cover-dot" aria-hidden="true">·</span>
									{memberLabel}
								{/if}
							</span>
						</div>
						<div class="channel-identity">
							<img class="channel-avatar" src={account.avatar} alt="" />
							<div class="channel-meta">
								<div class="channel-name-row">
									<h1 class="channel-title">{@html displayName}</h1>
									<span class="channel-kind" title="NodeInfo software: peertube">
										<span class="material-symbols-outlined" aria-hidden="true">movie</span>
										{$t(I18nTags.groups.channel_label)}
									</span>
								</div>
								<span class="channel-acct secondary-read-text-color">@{account.acct}</span>
								<div class="channel-stats secondary-read-text-color">
									<span>
										{$t(
											videos.length === 1
												? I18nTags.groups.channel_video_one
												: I18nTags.groups.channel_video_many,
											{ count: videos.length }
										)}
									</span>
									{#if memberLabel}
										<span class="cover-dot" aria-hidden="true">·</span>
										<span>{memberLabel}</span>
									{/if}
									{#if account.url}
										<span class="cover-dot" aria-hidden="true">·</span>
										<a
											class="channel-open"
											href={account.url}
											target="_blank"
											rel="noopener noreferrer"
										>{channel.host} ↗</a>
									{/if}
								</div>
								{#if hasNote}
									<p class="channel-note secondary-read-text-color">{@html noteHtml}</p>
								{/if}
							</div>
							<div class="channel-actions">
								<button
									class="primary-action area-groups-bg-color"
									type="button"
									disabled={toggling}
									onclick={() => void toggleJoin()}
								>
									{toggling
										? $t(I18nTags.groups.searching)
										: isJoined
											? $t(I18nTags.groups.leave_btn)
											: $t(I18nTags.groups.join_btn)}
								</button>
							</div>
						</div>
					</section>
				{/if}

				{#if error}
					<p class="status-hint error">{error}</p>
				{/if}
				{#if actionError}
					<p class="status-hint error action-error">{actionError}</p>
				{/if}

				{#if !isJoined && !channel}
					<section class="join-prompt card-surface">
						<span class="material-symbols-outlined join-prompt-icon" aria-hidden="true">group_add</span>
						<p class="join-prompt-text">{$t(I18nTags.groups.join_to_post)}</p>
						<button
							class="primary-action area-groups-bg-color"
							type="button"
							disabled={toggling}
							onclick={() => void toggleJoin()}
						>
							{toggling ? $t(I18nTags.groups.searching) : $t(I18nTags.groups.join_btn)}
						</button>
					</section>
				{/if}

				{#if channel}
					<VideoGrid
						{videos}
						featured={videos[0] ?? null}
						loading={videosLoading}
						error={videosError}
						hasMore={videosHasMore}
						onLoadMore={() => void loadMoreVideos()}
					/>
				{:else}
					<section class="compose-section card-surface">
						<h2 class="section-title">{$t(I18nTags.groups.post_by_mentioning, { acct: account.acct })}</h2>
						<form
							class="compose-row"
							onsubmit={(e) => {
								e.preventDefault();
								void submitPost();
							}}
						>
							<textarea
								class="compose-input"
								name="group_post"
								placeholder={$t(I18nTags.groups.post_placeholder)}
								aria-label={$t(I18nTags.groups.post_placeholder)}
								bind:value={draft}
							></textarea>
							<button class="primary-action primary-theme-bg-color" type="submit" disabled={posting || !draft.trim()}>
								{posting ? $t(I18nTags.groups.searching) : $t(I18nTags.statusCard.submit_post)}
							</button>
						</form>
						{#if postError}
							<p class="status-hint error post-error">{postError}</p>
						{/if}
					</section>
				{/if}

				<!-- The group actor's outbox is the interactive surface: each post is
				     a full StatusCard (favourite / boost / reply / comment), which a
				     PeerTube channel needs just as much as a forum group. For a
				     channel the grid above is the browse view; this feed carries the
				     actions. -->
				<section class="timeline-section">
					<h2 class="section-title">{$t(I18nTags.groups.posts_section)}</h2>
					{#if lemmyBranch}
						<p class="lemmy-banner" role="status">
							{$t(I18nTags.groups.lemmy_source, { domain: lemmyDomain })}{
								!isJoined ? ` ${$t(I18nTags.groups.lemmy_readonly_reason)}` : ''
							}
						</p>
					{/if}
					{#if statuses.length === 0}
						<EmptyState
							icon="forum"
							title={$t(I18nTags.pageCopy.empty_no_posts_title)}
							description={$t(I18nTags.groups.empty_timeline)}
							compact
						/>
					{:else if visibleStatuses.length === 0}
						<p class="status-hint">{$t(I18nTags.groups.no_matches, { term: communityQuery.trim() })}</p>
					{:else}
						<div class="timeline">
							{#each visibleStatuses as status (status.id)}
								<StatusCard {status} remoteReadonly={lemmyBranch} navigable={!lemmyBranch} />
							{/each}
						</div>
						{#if lemmyBranch && lemmyCursor}
							<button
								class="load-more-btn secondary-action"
								type="button"
								disabled={lemmyLoadingMore}
								onclick={() => void loadMoreLemmy()}
							>
								{lemmyLoadingMore
									? $t(I18nTags.groups.searching)
									: $t(I18nTags.groups.load_more)}
							</button>
						{/if}
					{/if}
				</section>
			</div>
		</div>
	{/if}
</div>

<style>
	/* Group detail is a lake page (the frame's measure, #128); this rule owns the
	   rail + column split. */
	.group-layout {
		display: grid;
		grid-template-columns: 320px minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}
	/* A PeerTube channel has no left rail: identity moves into a full-width
	   channel header above the video grid (see the mock on issue #73). */
	.group-layout.channel-layout {
		grid-template-columns: minmax(0, 1fr);
	}
	@media (max-width: 900px) {
		.group-layout {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.group-rail {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.group-feed {
		display: flex;
		flex-direction: column;
		/* one number owns the column rhythm: TIMELINE_WATER_FALL_GUTTER
		   (src/lib/constants.ts), no per-child margin-bottoms below */
		gap: 24px;
		min-width: 0;
	}

	/* Card chrome is `.card-surface` (#105); the rail keeps its own clipping so a
	   cover in the card cannot spill past the shared corner. */
	.rail-card {
		overflow: hidden;
	}

	.rail-topbar {
		display: flex;
		align-items: center;
		padding: 8px 8px 0;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
		align-self: center;
	}
	.back-link:hover {
		background: rgba(0, 0, 0, 0.05);
		text-decoration: none;
	}

	.rail-cover {
		position: relative;
		height: 140px;
		background-size: cover;
		background-position: center;
	}
	.cover-overlay {
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: 10px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: 2px;
		background: rgba(0, 0, 0, 0.55);
		color: #fff;
		font-size: var(--type-body-size);
		font-weight: 400;
		max-width: calc(100% - 24px);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		z-index: 1;
	}
	.cover-globe {
		font-size: var(--icon-inline);
	}
	.cover-dot {
		opacity: 0.8;
	}

	.rail-identity {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
		padding: 16px;
	}
	.rail-avatar {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
		margin-top: -28px;
		border: 3px solid var(--dialog-bg);
		background: var(--dialog-bg);
		position: relative;
		z-index: 2;
	}
	.rail-title {
		margin: 8px 0 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.rail-acct {
		font-size: var(--type-small-size);
	}
	.rail-note {
		margin: 8px 0 0;
		font-size: var(--type-small-size);
		line-height: 1.4;
		overflow-wrap: anywhere;
	}
	.rail-note :global(a) {
		color: var(--secondary);
	}
	.rail-identity .primary-action {
		margin-top: 12px;
	}

	.filter-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
	}
	.filter-row .material-symbols-outlined {
		font-size: var(--icon-nav);
		flex-shrink: 0;
	}
	.filter-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		color: var(--text);
	}

	.members-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		padding: 16px 16px 0;
		margin-bottom: 12px;
	}
	.members-head .section-title {
		margin: 0;
	}
	.members-count {
		font-weight: 400;
	}
	.see-all {
		border: none;
		background: none;
		padding: 0;
		color: var(--secondary);
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		font-weight: 400;
		cursor: pointer;
		flex-shrink: 0;
	}
	.see-all:hover {
		text-decoration: underline;
	}
	.members-grid {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 8px;
		padding: 0 16px 16px;
	}
	@media (max-width: 900px) {
		.members-grid {
			grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
		}
	}
	.member-item {
		border: none;
		border-radius: 2px;
		padding: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		background: none;
		cursor: pointer;
		font-family: var(--font-family);
		min-width: 0;
	}
	.member-item:hover .member-name {
		text-decoration: underline;
	}
	.member-avatar {
		width: 100%;
		aspect-ratio: 1 / 1;
		border-radius: 2px;
		object-fit: cover;
		background: var(--track);
	}
	.member-name {
		font-size: var(--type-meta-size);
		font-weight: 400;
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.member-acct {
		font-size: var(--type-small-size);
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.section-title {
		margin: 0 0 12px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}

	/* Card chrome is `.card-surface` (#105); the row layout is the prompt's role. */
	.join-prompt {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
	}
	.join-prompt-icon {
		flex-shrink: 0;
		font-size: var(--icon-nav);
		color: var(--secondary);
	}
	.join-prompt-text {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--type-button-size);
		color: var(--text);
	}

	/* Card chrome is `.card-surface` (#105); padding is the composer's role. */
	.compose-section {
		padding: 16px;
	}
	.compose-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.compose-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 10px 12px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		color: var(--text);
		background: var(--background);
		outline: none;
		resize: vertical;
		min-height: 44px;
	}
	.compose-input:focus {
		border-color: var(--secondary);
	}
	.post-error {
		margin: 8px 0 0;
	}

	.timeline-section .section-title {
		margin-bottom: 0;
	}
	/* tiles stack at the column width, no width cap, so they share the
	   composer + join-card edges, with the shared tile gutter between them */
	.timeline {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.lemmy-banner {
		margin: 0 0 12px;
		padding: 10px 14px;
		border: 1px solid var(--border-color, #e5e5e5);
		border-left: 3px solid var(--warning, #e6a700);
		border-radius: 2px;
		background: color-mix(in srgb, var(--warning, #e6a700) 8%, transparent);
		color: var(--secondary-text, #666);
		font-size: var(--type-body-size);
		line-height: 1.4;
	}
	.load-more-btn {
		margin-top: 12px;
		align-self: center;
	}
	.action-error {
		margin: 0;
	}

	/* ---- PeerTube channel header (no left rail) ---- */
	/* Card chrome is `.card-surface` (#105); the 180px cover is a full-bleed
	   band, so the header keeps its own clipping. */
	.channel-header {
		overflow: hidden;
	}
	.channel-topbar {
		display: flex;
		align-items: center;
		padding: 8px 8px 0;
	}
	.channel-cover {
		position: relative;
		height: 180px;
		background-size: cover;
		background-position: center;
	}
	.channel-identity {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		padding: 0 16px 16px;
	}
	.channel-avatar {
		width: 80px;
		height: 80px;
		border-radius: 50%;
		object-fit: cover;
		margin-top: -40px;
		border: 4px solid var(--dialog-bg);
		background: var(--dialog-bg);
		position: relative;
		z-index: 2;
		flex-shrink: 0;
	}
	.channel-meta {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding-top: 12px;
		min-width: 0;
		flex: 1;
	}
	.channel-name-row {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.channel-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.channel-kind {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-size: var(--type-meta-size);
		font-weight: 400;
		color: var(--primary);
		border: 1px solid var(--border-color);
		background: var(--background);
		padding: 2px 6px;
		border-radius: 2px;
		white-space: nowrap;
	}
	.channel-kind .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.channel-acct {
		font-size: var(--type-small-size);
	}
	.channel-stats {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
		font-size: var(--type-small-size);
		margin-top: 2px;
	}
	.channel-open {
		color: var(--secondary);
	}
	.channel-note {
		margin: 8px 0 0;
		font-size: var(--type-small-size);
		line-height: 1.4;
		overflow-wrap: anywhere;
	}
	.channel-note :global(a) {
		color: var(--secondary);
	}
	.channel-actions {
		padding-top: 12px;
		flex-shrink: 0;
	}
	@media (max-width: 700px) {
		.channel-identity {
			flex-wrap: wrap;
		}
	}
</style>
