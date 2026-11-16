<script module lang="ts">
	import type { Entity } from 'megalodon';
	import { get } from 'svelte/store';
	import { auth as authStore } from '$lib/stores/auth';
	import { getStatusContext } from '$lib/api';

	// Thread-context cache shared by EVERY card (module scope, not per
	// instance): the same status rendered twice, remounted by masonry, or
	// re-rendered after a scope change reuses one entry instead of refetching.
	// Keys are server-scoped (status ids are not globally unique) and the
	// whole cache is dropped on logout / server / account switch.
	const contextCache = new Map<string, { at: number; context: Entity.Context }>();
	const contextInflight = new Map<string, Promise<Entity.Context | null>>();
	const CONTEXT_TTL_MS = 60_000;

	function contextScope(): string {
		try {
			const { mastodonServerUri, currentUserAccount } = get(authStore);
			return `${(mastodonServerUri ?? '').replace(/\/+$/, '')}:${currentUserAccount?.id ?? ''}`;
		} catch {
			return '';
		}
	}

	function contextKey(id: string): string {
		return `${contextScope()}|${id}`;
	}

	/** Drop the thread-context cache (logout / server / account switch). */
	export function clearContextCache(): void {
		contextCache.clear();
		// In-flight promises resolve into a cleared map, harmless (one write).
	}

	let lastContextScope = contextScope();
	try {
		authStore.subscribe(() => {
			const scope = contextScope();
			if (scope !== lastContextScope) {
				lastContextScope = scope;
				clearContextCache();
			}
		});
	} catch {
		// store unavailable, skip
	}

	/** Single-flight, TTL-cached `GET /statuses/:id/context`; `null` on failure. */
	function loadContext(id: string): Promise<Entity.Context | null> {
		const key = contextKey(id);
		const hit = contextCache.get(key);
		if (hit && Date.now() - hit.at < CONTEXT_TTL_MS) return Promise.resolve(hit.context);
		const inflight = contextInflight.get(key);
		if (inflight) return inflight;
		const promise = getStatusContext(id)
			.then((context) => {
				contextCache.set(key, { at: Date.now(), context });
				return context;
			})
			.catch(() => null);
		contextInflight.set(key, promise);
		void promise.finally(() => contextInflight.delete(key));
		return promise;
	}
</script>

<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { sanitizeHtml } from '$lib/sanitize';
	import { computeHashtagBar } from '$lib/hashtagBar';
	import { getFromNowTime, formatFullDate, fullFediverseHandle } from '$lib/formatter';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		reblogStatus,
		unreblogStatus,
		favouriteStatus,
		unfavouriteStatus,
		bookmarkStatus,
		unbookmarkStatus,
		deleteStatus,
		muteStatus,
		unmuteStatus,
		blockAccount,
		postStatus
	} from '$lib/api';
	import { pickTrendingBandageTag, pickBandageTag, getTrendingTagNames, getRelatedTags, getTagCarousel } from '$lib/api/tagInsights';
	import { detectPlaceLink } from '$lib/api/geolinks';
	import PlaceCard from '$lib/components/PlaceCard.svelte';
	import VideoCard from '$lib/components/VideoCard.svelte';
	import type { PeerTubeVideo } from '$lib/api/peertube';
	import { isLemmySourcedId } from '$lib/api/groups';
	import { reconcileReaction } from '$lib/reactions';
	import { EASE_LINEAR, FLIP_MS, FLIP_EASE, SETTLE_MS, prefersReducedMotion } from '$lib/motion';
	import {
		BOOSTER_FACES,
		boosterKey,
		boostersAsked,
		boosterPiles,
		fillBoosters
	} from '$lib/boosters';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';
	import MediaViewer from '$lib/components/MediaViewer.svelte';
	import VideoPlayer from '$lib/components/VideoPlayer.svelte';
	import Popover from '$lib/components/Popover.svelte';
	import { anchored } from '$lib/anchored';

	/**
	 * The full status card (issue #53 rework). Per the research:
	 *
	 * - The flip belongs to the hashtag bandage ONLY: clicking the image now
	 *   opens the MediaViewer slideshow; the thread lives on /statuses/[id]
	 *   (card body/time navigate there).
	 * - The card shows 1-3 recent comments inline (from `context.descendants`,
	 *   single-flight cached) with a `View all N →` link.
	 * - Avatar/name open an account popover (profile / copy / mention);
	 *   the booster of a reblog is attributed with `statusCard_originally_shared_by`.
	 * - The flip back face is a real tag-timeline carousel with co-occurring
	 *   "Also related" tags (client-derived, cached).
	 *
	 * Clicking the card body navigates to `/statuses/<id>` unless `navigable`
	 * is false, or the click landed on an interactive element (links, buttons,
	 * media, `[data-no-nav]`).
	 */
	let {
		status,
		navigable = true,
		detailMode = false,
		onreply,
		remoteReadonly = false,
		chrome = 'card',
		rail = null
	}: {
		status: Entity.Status;
		/** Why the post is in a catch-up set (#179): a 3px top rail (Cap rule). Null draws none. */
		rail?: 'reply' | 'boost' | null;
		/** When true (default), clicking the card body opens the status detail page. */
		navigable?: boolean;
		/**
		 * Detail/thread mode (visual-review #6): on the `/statuses/[id]` page the
		 * route already renders the full `Replies (N)` conversation, so the card's
		 * own inline comment summary + `View all` would duplicate + self-link to
		 * the same page. Set true to hide that block.
		 */
		detailMode?: boolean;
		/**
		 * Optional handler for the Reply button (used by the detail page so it
		 * can refresh the thread after posting). When omitted the card opens
		 * its own ComposeDialog in reply mode.
		 */
		onreply?: (status: Entity.Status) => void;
		/**
		 * Read-only remote provenance (issue #57): Lemmy-sourced statuses
		 * cannot be boosted/favourited/replied from here: greyed, not
		 * hidden. Auto-detected from the `lemmy:` id prefix as well, so a
		 * Lemmy id can never reach megalodon even without this prop.
		 */
		remoteReadonly?: boolean;
		/**
		 * Card surface (issue #126). `flat` keeps the card's own layout but drops
		 * the border, fill, shadow and hover lift, for an embedding surface that
		 * already has chrome (a notification card). The feed keeps `card`.
		 */
		chrome?: 'card' | 'flat';
	} = $props();

	/** Per-instance DOM id, used to keep the clamp toggle's `aria-controls` unique. */
	const uid = $props.id();

	const target = $derived(status.reblog ?? status);
	const isRemote = $derived(remoteReadonly || isLemmySourcedId(target.id));
	const remoteHint = $derived($t(I18nTags.groups.lemmy_readonly_hint));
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
	const avatar = $derived(target.account.avatar);
	const createdAt = $derived(getFromNowTime(target.created_at));
	const fullDate = $derived(formatFullDate(target.created_at));
	const detailHref = $derived(`/statuses/${target.id}`);

	const allMedia = $derived(target.media_attachments);
	/** Media cap: first 4 render; the rest collapse into the `+N` badge. */
	const mediaList = $derived(allMedia.slice(0, 4));
	const mediaCount = $derived(mediaList.length);
	const mediaOverflow = $derived(allMedia.length - mediaList.length);

	/**
	 * A detected OSM/geo map link (issue #67 §3 "Rendering in Activity+"):
	 * renders a place card (name/address/click-to-load map) instead of the
	 * plain link preview. Scans `target.content`, same source the hashtag
	 * bar already parses.
	 */
	const placeLink = $derived(browser ? detectPlaceLink(target.content) : null);

	/**
	 * Link previews only render for `link` cards: Mastodon `photo`/`video`/
	 * `rich` cards duplicate what the media panel already shows, so they are
	 * intentionally skipped (issue #53 decision; documented, not a bug). A
	 * detected place link also skips the generic preview: the richer place
	 * card below replaces it rather than showing both for the same URL.
	 */
	const hasCard = $derived(
		!placeLink && Boolean(target.card && target.card.type === 'link' && (target.card.image || target.card.title))
	);

	/**
	 * A linked-video card (`card.type === 'video'`, issue #73): rendered with
	 * the same `VideoCard` tile the PeerTube channel grid uses, so a video link
	 * in a normal timeline gets a thumbnail + inline player instead of a bare
	 * anchor. `duration`/`views`/`publishedAt` are not in the Mastodon card, so
	 * they stay empty (`VideoCard` hides them).
	 */
	const videoCard = $derived.by((): PeerTubeVideo | null => {
		const c = target.card;
		if (!c || c.type !== 'video' || !(c.image || c.embed_url)) return null;
		// A card alongside uploaded media duplicates the media panel (issue #53
		// rule); this is only for a *linked* video with no attachments.
		if (target.media_attachments.length > 0) return null;
		return {
			id: c.url,
			title: c.title || c.provider_name || c.url,
			thumbnail: c.image ?? '',
			durationSeconds: 0,
			views: null,
			publishedAt: '',
			url: c.url,
			embedUrl: c.embed_url ?? c.url,
			isLive: false
		};
	});

	/** Direct-message statuses cannot be boosted (old SimpleActionBar rule). */
	const canBoost = $derived(target.visibility !== 'direct');

	// --- spoiler / sensitive reveal state ---
	let spoilerRevealed = $state(false);
	let sensitiveRevealed = $state(false);
	/** The visible "Show content"/"Hide content" label toggle. */
	let spoilerToggleEl = $state<HTMLButtonElement | null>(null);

	// --- long-post clamp (issue #60) ---
	// The body is capped at `--content-clamp-lines` (10) rendered lines with a
	// CW-style Show more / Show less toggle. `contentOverflows` is measured,
	// never guessed from the source, so a short post gets no button and no
	// layout jump.
	let contentExpanded = $state(false);
	let contentOverflows = $state(false);
	let contentBodyEl = $state<HTMLElement | null>(null);
	/** The detail page exists to read the post in full, so never clamp there. */
	const clampable = $derived(!detailMode);
	/**
	 * Unique per *component instance*, not per status: a status can render
	 * twice in one list (pinned + timeline), and a status-keyed id would then
	 * appear twice in the DOM, leaving `aria-controls` ambiguous. `$props.id()`
	 * is unique per instance and stable for its lifetime, so the reference
	 * survives masonry recycling; the status id is kept for debuggability.
	 */
	const contentBodyId = $derived(
		`content-body-${uid}-${target.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
	);

	// --- action bar state (optimistic overrides of the server-provided values) ---
	let favOverrides = $state<{ favourited: boolean; count: number } | null>(null);
	let reblogOverrides = $state<{ reblogged: boolean; count: number } | null>(null);
	// --- reaction busy state: one flag per chip (issue #156) ---
	// These are two independent affordances, not one control. A single shared
	// `actionBusy` flag made a favourite round-trip dim (`.action-btn:disabled`
	// is 50% opacity) and disable the boost chip next to it, so on a slow server
	// the neighbour greyed out for hundreds of milliseconds. Each flag guards
	// exactly its own chip: that is what still stops a double press on the same
	// chip from firing two requests, and nothing else is gated by them.
	let favouriteBusy = $state(false);
	let reblogBusy = $state(false);
	// `bookmarked` is optimistic; seed from a fresh status only (id-keyed reset),
	// so a card reused across statuses doesn't keep the previous post's state.
	let bookmarked = $state(false);
	let bookmarkBusy = $state(false);
	// Server-reported mute state for THIS status (reflects `target.muted`).
	// Seeded in the id-keyed effect below; plain false here avoids an early
	// local-state reference to `target` (svelte state_referenced_locally).
	let statusMuted = $state(false);
	// Transient feedback for destructive menu actions (delete/mute/block).
	let cardNotice: { kind: 'success' | 'error'; text: string } | null = $state(null);

	// --- flip state (hashtag bandage → carousel) ---
	let flipped = $state(false);
	let flipInnerEl = $state<HTMLElement | null>(null);
	let frontFaceEl = $state<HTMLElement | null>(null);
	let backFaceEl = $state<HTMLElement | null>(null);
	let bandageEl = $state<HTMLElement | null>(null);
	let hashPosts = $state<Entity.Status[]>([]);
	let hashIndex = $state(0);
	let hashLoading = $state(false);
	let relatedTags = $state<string[]>([]);
	let hashTagKey = $state('');

	// --- media viewer state ---
	let viewerOpen = $state(false);
	let viewerStart = $state(0);

	// --- inline comment expand state ---
	let commentExpanded = $state(false);
	let commentText = $state('');
	let commentPosting = $state(false);
	let commentsExpanded = $state(false);
	let commentsLoading = $state(false);
	let commentsLoaded = $state(false);
	let descendants = $state<Entity.Status[]>([]);
	let menuOpen = $state(false);
	let menuConfirming: 'delete' | null = $state(null);

	// --- account popover (avatar / name / booster) ---
	let personAccount = $state<Entity.Account | null>(null);
	// Trigger rows for the two overlays. Both overlays are portalled to
	// document.body (see $lib/anchored): the card's flip faces make it a
	// stacking context, so a z-index inside can never beat the next masonry tile.
	let personHitEl = $state<HTMLElement | null>(null);
	let menuBtnEl = $state<HTMLButtonElement | null>(null);
	let menuDropdownEl = $state<HTMLDivElement | null>(null);

	// --- mention compose state ---
	let mentionOpen = $state(false);
	let mentionTarget = $state<Entity.Account | null>(null);

	const favourited = $derived(favOverrides ? favOverrides.favourited : Boolean(target.favourited));
	const favouritesCount = $derived(favOverrides ? favOverrides.count : target.favourites_count);
	const reblogged = $derived(reblogOverrides ? reblogOverrides.reblogged : Boolean(target.reblogged));
	const reblogsCount = $derived(reblogOverrides ? reblogOverrides.count : target.reblogs_count);

	// --- the stamp: reaction chips (issue #131) --------------------------------
	// The visible count never shows 0 ("+1" instead), so the roll, the width
	// window and the spoken count all read the same number.
	const displayedFavourites = $derived(favouritesCount || 1);
	/** Digits in the count: the roll window is held this many `ch` wide. */
	const favouriteCountDigits = $derived(String(displayedFavourites).length);
	/**
	 * Which way the count rolled last. Derived from the numbers, not set by the
	 * toggle, so a server correction or a failed request rolling back reverses
	 * the same gesture.
	 */
	let favouriteRoll = $state<'up' | 'down' | null>(null);
	let lastDisplayedFavourites: number | null = null;
	$effect(() => {
		const next = displayedFavourites;
		if (lastDisplayedFavourites === null || next === lastDisplayedFavourites) {
			lastDisplayedFavourites = next;
			return;
		}
		favouriteRoll = next > lastDisplayedFavourites ? 'up' : 'down';
		lastDisplayedFavourites = next;
	});

	let favouriteBtnEl = $state<HTMLButtonElement | null>(null);
	let boostBtnEl = $state<HTMLButtonElement | null>(null);
	// One settle handle per chip. They used to share a single handle, so a press
	// on one chip cancelled the other chip's settle mid-flight (issue #156).
	let favouriteSettle: Animation | null = null;
	let boostSettle: Animation | null = null;

	/**
	 * Settle the 1px shadow under a pressed reaction chip, then fade it out:
	 * the acknowledgement has an end instead of lingering. Colour is NOT
	 * transitioned (the fill lands in one frame, as the reference does), and
	 * the press itself is CSS `:active`, so keyboard activation gets it too.
	 * Runs under reduced motion as well, press, colour and the settle survive;
	 * only travel is silenced.
	 *
	 * `previous` is the PRESSED CHIP's own handle, returned again so the caller
	 * keeps owning it: a repeated press restarts that chip's settle and cannot
	 * touch the other chip's (issue #156).
	 */
	function settleStamp(el: HTMLElement | null, previous: Animation | null): Animation | null {
		if (!browser || !el) return previous;
		previous?.cancel();
		// The colour is mixed from `--text`, so the 1px shadow darkens under a
		// Light chip and glints under a Dark one instead of vanishing on the
		// near-black card.
		const shadow = (alpha: string) => `0 1px 1px color-mix(in srgb, var(--text) ${alpha}, transparent)`;
		return el.animate([{ boxShadow: shadow('35%') }, { boxShadow: shadow('0%') }], {
			duration: SETTLE_MS,
			easing: EASE_LINEAR
		});
	}

	// Seed/refresh `bookmarked` when a DIFFERENT status is rendered into a reused
	// card. Keyed on `status.id`, never on `target.bookmarked`, so the effect
	// doesn't clobber an optimistic toggle while the user is on the same post.
	let lastBookmarkedId: string | null = null;
	$effect(() => {
		const id = status.id;
		if (lastBookmarkedId !== id) {
			lastBookmarkedId = id;
			bookmarked = Boolean(target.bookmarked);
			statusMuted = Boolean(target.muted);
		}
	});

	/**
	 * Wrap every word of the rendered body in a `.rw` span so a redacted body
	 * can draw one bar per word. Runs whenever `{@html}` re-renders the body;
	 * the spans are inert outside `.redacted`, so they stay after a reveal.
	 */
	$effect(() => {
		void content;
		const el = contentBodyEl;
		if (!el || !target.spoiler_text) return;
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		const nodes: Text[] = [];
		while (walker.nextNode()) {
			const node = walker.currentNode as Text;
			if (node.data.trim() && !(node.parentElement?.classList.contains('rw'))) nodes.push(node);
		}
		for (const node of nodes) {
			const frag = document.createDocumentFragment();
			for (const part of node.data.split(/(\s+)/)) {
				if (!part) continue;
				if (/^\s+$/.test(part)) {
					frag.append(part);
				} else {
					const span = document.createElement('span');
					span.className = 'rw';
					span.textContent = part;
					frag.append(span);
				}
			}
			node.replaceWith(frag);
		}
	});

	/**
	 * Measure whether the rendered body overflows the `--content-clamp-lines`
	 * cap, and reset the expanded state when masonry recycles this card for a
	 * different status (same id-keyed pattern as the `bookmarked` reset above).
	 * Reading `content`
	 * re-measures on any content change; the ResizeObserver covers width changes
	 * (column resize, window resize, font zoom). No rAF: the effect runs in the
	 * same flush as the DOM write, so a long post never flashes full height.
	 */
	let lastClampId: string | null = null;
	$effect(() => {
		const id = target.id;
		const body = content;
		if (lastClampId !== id) {
			lastClampId = id;
			contentExpanded = false;
			contentOverflows = false;
		}
		if (!clampable || !body) {
			contentOverflows = false;
			return;
		}
		const el = contentBodyEl;
		if (!el) return;
		const measure = () => {
			// Only measured while the cap is applied; expanded, the box is full
			// height and scrollHeight === clientHeight for every post.
			if (contentExpanded) return;
			contentOverflows = el.scrollHeight > el.clientHeight + 1;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	});

	function toggleContentExpanded(event: Event) {
		event.stopPropagation();
		contentExpanded = !contentExpanded;
	}

	// Localized action labels (re-resolve on locale change).
	const boostLabel = $derived($t(reblogged ? I18nTags.statusCard.undo_boost : I18nTags.statusCard.boost));
	const favouriteLabel = $derived(
		$t(favourited ? I18nTags.statusCard.remove_favourite : I18nTags.statusCard.favourite)
	);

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
		if (isRemote) return;
		if (onreply) {
			onreply(target);
			return;
		}
		replyTarget = target;
		replyOpen = true;
	}

	async function toggleFavourite() {
		// Only this chip's flag, plus the remote (read-only) case: the boost chip
		// must stay operable while this request is in flight (issue #156).
		if (favouriteBusy || isRemote) return;
		favouriteBusy = true;
		favouriteSettle = settleStamp(favouriteBtnEl, favouriteSettle);
		const prev = { favourited, count: favouritesCount };
		const next = { active: !prev.favourited, count: prev.count + (prev.favourited ? -1 : 1) };
		favOverrides = { favourited: next.active, count: next.count };
		try {
			const updated = prev.favourited
				? await unfavouriteStatus(target.id)
				: await favouriteStatus(target.id);
			// Mastodon ≥ 4.4 answers a federated un-favourite with the pre-change
			// count; the helper keeps the gesture's number (issue #159).
			const settled = reconcileReaction(next, prev.favourited ? 'remove' : 'add', {
				active: updated.favourited,
				count: updated.favourites_count
			});
			favOverrides = { favourited: settled.active, count: settled.count };
		} catch {
			favOverrides = prev;
		} finally {
			favouriteBusy = false;
		}
	}

	async function toggleReblog() {
		if (reblogBusy || !canBoost || isRemote) return;
		reblogBusy = true;
		boostSettle = settleStamp(boostBtnEl, boostSettle);
		const prev = { reblogged, count: reblogsCount };
		const next = { active: !prev.reblogged, count: prev.count + (prev.reblogged ? -1 : 1) };
		reblogOverrides = { reblogged: next.active, count: next.count };
		try {
			const updated = prev.reblogged
				? await unreblogStatus(target.id)
				: await reblogStatus(target.id);
			// Same rule as the favourite chip: a federated boost/unboost can come
			// back with the pre-change count, and it must not undo the gesture.
			const settled = reconcileReaction(next, prev.reblogged ? 'remove' : 'add', {
				active: updated.reblogged,
				count: updated.reblogs_count
			});
			reblogOverrides = { reblogged: settled.active, count: settled.count };
		} catch {
			reblogOverrides = prev;
		} finally {
			reblogBusy = false;
		}
	}

	function onCardClick(event: MouseEvent) {
		if (!navigable) return;
		// Never navigate when the click landed on a link, button, or other
		// interactive element (avatar, name, action bar, spoiler toggle,
		// sensitive cover, link preview, media).
		const el = event.target as HTMLElement | null;
		if (el?.closest('a, button, [data-no-nav]')) return;
		void goto(detailHref);
	}

	function onCardKeydown(event: KeyboardEvent) {
		if (!navigable) return;
		if (event.key !== 'Enter' && event.key !== ' ') return;
		// Let interactive controls keep their native activation. keydown bubbles
		// from inner elements up to the card, so guard FIRST, otherwise
		// preventDefault swallows Enter/Space on every button/link/input inside,
		// making the whole card keyboard-dead.
		const el = event.target as HTMLElement | null;
		if (el?.closest('a, button, [data-no-nav], input, textarea, [role="button"]')) return;
		event.preventDefault();
		void goto(detailHref);
	}

	function onLinkPreviewClick(event: Event) {
		event.stopPropagation();
		if (target.card?.url) window.open(target.card.url, '_blank', 'noopener');
	}

	function revealSensitive(event: Event) {
		event.stopPropagation();
		sensitiveRevealed = true;
	}

	/** Re-censor: hide the sensitive media again, and any slideshow opened from it. */
	function hideSensitive(event: Event) {
		event.stopPropagation();
		sensitiveRevealed = false;
		viewerOpen = false;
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
	/**
	 * Behind a content warning the body still renders, as redacted word bars
	 * (`.rw` spans), so revealing it swaps ink for bars without changing the
	 * card's height: masonry never reflows on Show content.
	 */
	const redacted = $derived(Boolean(target.spoiler_text) && !spoilerRevealed);

	function toggleSpoiler(event: Event) {
		event.stopPropagation();
		spoilerRevealed = !spoilerRevealed;
	}

	/**
	 * The redacted body is `inert` + `aria-hidden` (the words must never reach
	 * AT), so its own click cannot be a handler. A transparent overlay button
	 * sits above the bars instead: it is named "Show content", reveals on
	 * click/Enter/Space, and hands focus to the visible toggle so the keyboard
	 * user lands on "Hide content" rather than on a vanished element.
	 */
	async function revealSpoilerFromBody(event: Event) {
		event.stopPropagation();
		spoilerRevealed = true;
		await tick();
		spoilerToggleEl?.focus();
	}

	// --- bandage tag: trending rank on mount (one cached call), per-tag
	// history fallback deferred to flip (Fix 2: the history path costs one
	// request per tag per card, never pay it for below-the-fold cards).
	const tags = $derived(target.tags.map((tag) => tag.name));
	let bandageTag = $state<string | null>(null);
	/** Set once the reader picks a tag from the stack; the flip then keeps it. */
	let bandagePicked = false;
	/** Top of the stack (the trending pick); fixed while the reader clicks around. */
	let stackLead = $state<string | null>(null);
	$effect(() => {
		if (tags.length === 0) {
			bandageTag = stackLead = null;
			return;
		}
		// Paint the first tag immediately; upgrade when the trending pick lands.
		bandageTag = stackLead = tags[0];
		const snapshot = tags;
		void getTrendingTagNames().then((trending) => {
			const picked = pickBandageTag(snapshot, trending);
			if (picked && !bandagePicked) bandageTag = stackLead = picked;
		}, () => undefined);
	});

	/**
	 * The bandage stack: the trending pick leads, then every other tag on
	 * the post in post order. Only the lead shows at rest; the rest open on
	 * hover/focus (tap on touch). This is the post's whole tag list: the
	 * old hashtag row under the media is gone, and the tag-only last line
	 * is still stripped from the body (computeHashtagBar). Clicking any tab
	 * flips the card to that tag.
	 */
	const BANDAGE_STACK_COLUMN_MAX = 25;
	const bandageTags = $derived.by(() => {
		if (!stackLead) return [];
		const lead = stackLead.toLowerCase();
		const seen = new Set([lead]);
		const rest = tags.filter((tag) => {
			const key = tag.toLowerCase();
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		return [stackLead, ...rest];
	});
	/**
	 * Tabs per column: up to 25, but never past the card's bottom edge. When
	 * the column would run off the card the list continues in a second
	 * column to its left (and so on). Measured each time the list opens.
	 */
	let bandagePerColumn = $state(BANDAGE_STACK_COLUMN_MAX);
	function measureBandageColumns() {
		const stack = bandageEl;
		const card = stack?.closest('.status-card');
		const lead = stack?.querySelector<HTMLElement>('.bandage');
		if (!stack || !card || !lead) return;
		const GAP = 4;
		const tab = lead.offsetHeight + GAP;
		const top = stack.getBoundingClientRect().bottom + GAP;
		const room = card.getBoundingClientRect().bottom - top - 8;
		const fits = Math.floor((room + GAP) / tab);
		bandagePerColumn = Math.max(3, Math.min(BANDAGE_STACK_COLUMN_MAX, fits));
	}
	const bandageColumns = $derived.by(() => {
		const rest = bandageTags.slice(1);
		const columns: string[][] = [];
		for (let i = 0; i < rest.length; i += bandagePerColumn) {
			columns.push(rest.slice(i, i + bandagePerColumn));
		}
		return columns;
	});
	/** Touch has no hover: the first tap on the lead opens the stack. */
	let bandageOpen = $state(false);
	const canHover = browser && window.matchMedia('(hover: hover)').matches;

	// Visibility label (i18n; direct → "Shared with mentioned", etc.).
	const visibilityLabel = $derived(
		target.visibility === 'public'
			? $t(I18nTags.statusCard.visibility_public)
			: target.visibility === 'unlisted'
				? $t(I18nTags.statusCard.visibility_unlisted)
				: target.visibility === 'private'
					? $t(I18nTags.statusCard.visibility_private)
					: target.visibility === 'direct'
						? $t(I18nTags.statusCard.visibility_direct)
						: target.visibility
	);

	// ---------------------------------------------------------------------------
	// Flip (bandage-only; height-synced like the mock's syncFlipHeight)
	// ---------------------------------------------------------------------------

	const flipTransition = $derived(
		prefersReducedMotion() ? 'none' : `transform ${FLIP_MS}ms ${FLIP_EASE}`
	);

	/**
	 * Sync the flip-inner height to the active face (mock `syncFlipHeight`):
	 * both faces are absolutely stacked, so without this a taller back face
	 * overflows the tile. While flipped the inner height is pinned to the back
	 * face; otherwise it is cleared so the front face (in-flow, relative)
	 * sizes the tile naturally: lazy front images then grow the card instead
	 * of spilling out of a stale fixed height.
	 */
	async function syncFlipHeight(): Promise<void> {
		await tick();
		if (!flipInnerEl) return;
		if (flipped) {
			if (frontFaceEl && backFaceEl) {
				// Pin to the taller of the two faces so a shorter back face never
				// leaves a blank gap under the carousel (the mock's behavior).
				const height = Math.max(frontFaceEl.offsetHeight, backFaceEl.offsetHeight);
				if (flipInnerEl.offsetHeight !== height) flipInnerEl.style.height = `${height}px`;
			}
		} else if (flipInnerEl.style.height) {
			flipInnerEl.style.height = '';
		}
	}

	function flipToHashtag(event?: Event) {
		event?.stopPropagation();
		flipped = true;
		void syncFlipHeight();
		requestAnimationFrame(() => backFaceEl?.focus());
	}

	function flipToTag(tag: string, event: Event) {
		if (!canHover && !bandageOpen && bandageTags.length > 1 && tag === stackLead) {
			event.stopPropagation();
			measureBandageColumns();
			bandageOpen = true;
			return;
		}
		bandageOpen = false;
		// A tab click is an explicit choice: the back face shows exactly that
		// tag, so the flip-time trending upgrade must not swap it.
		bandagePicked = true;
		bandageTag = tag;
		flipToHashtag(event);
	}

	function flipBackFromHashtag() {
		flipped = false;
		void syncFlipHeight();
		requestAnimationFrame(() => {
			const tabs = bandageEl?.querySelectorAll<HTMLElement>('.bandage');
			const current = Array.from(tabs ?? []).find((tab) => tab.textContent?.trim() === `#${bandageTag}`);
			(current ?? tabs?.[0])?.focus();
		});
	}

	// Re-sync when the visible face's size changes (flip toggle, carousel
	// advance, related tags landing, comments expand/collapse).
	$effect(() => {
		if (!flipInnerEl) return;
		void flipped;
		void hashIndex;
		void hashPosts.length;
		void relatedTags.length;
		void commentsExpanded;
		void descendants.length;
		void syncFlipHeight();
	});

	/** Esc flips the card back; also closes the card menu. */
	function onWindowKeydown(event: KeyboardEvent) {
		const el = event.target as HTMLElement | null;
		if (el?.closest('input, textarea, [contenteditable]')) return;
		if (event.key !== 'Escape') return;
		if (flipped) {
			event.preventDefault();
			flipBackFromHashtag();
		} else if (menuOpen) {
			menuOpen = false;
			menuConfirming = null;
		}
	}

	// --- back-face carousel data (tag timeline + co-occurring related tags) ---
	async function loadHashData(): Promise<void> {
		if (!bandageTag) return;
		hashLoading = true;
		try {
			const [posts, related] = await Promise.all([
				getTagCarousel(bandageTag),
				getRelatedTags(bandageTag)
			]);
			if (!flipped || bandageTag !== hashTagKey) return; // user flipped back / moved on
			hashPosts = posts;
			hashIndex = 0;
			relatedTags = related;
		} catch {
			// cache/empty on failure, the back face renders its empty state
		} finally {
			hashLoading = false;
		}
	}

	$effect(() => {
		if (!flipped || !bandageTag) return;
		if (hashTagKey !== bandageTag) {
			hashTagKey = bandageTag;
			if (bandagePicked) {
				void loadHashData();
				return;
			}
			// History-aware upgrade now that the user flipped (was mount-time).
			void pickTrendingBandageTag(tags).then((picked) => {
				if (picked && picked !== hashTagKey) {
					hashTagKey = picked;
					bandageTag = picked;
				}
				void loadHashData();
			}, () => void loadHashData());
		}
	});

	function hashPrev() {
		if (hashPosts.length === 0) return;
		hashIndex = (hashIndex - 1 + hashPosts.length) % hashPosts.length;
		void syncFlipHeight();
	}

	function hashNext() {
		if (hashPosts.length === 0) return;
		hashIndex = (hashIndex + 1) % hashPosts.length;
		void syncFlipHeight();
	}

	/**
	 * Pager dots, windowed like the reference (a small set of dots + arrow
	 * keys, not one dot per post: visual-review #4). Returns up to DOT_MAX
	 * entries: the first, the current (with a neighbour on each side), the
	 * last, and `null` markers where a gap is elided with "…".
	 */
	const DOT_MAX = 5;
	const pagerDots = $derived.by(() => {
		const n = hashPosts.length;
		if (n <= DOT_MAX) return hashPosts.map((_, i) => i);
		// Candidate indices: first, current (± neighbourhood), last, deduped & sorted.
		const candidates = new Set<number>([
			0,
			Math.max(1, hashIndex - 1),
			hashIndex,
			Math.min(n - 2, hashIndex + 1),
			n - 1
		]);
		const sorted = [...candidates].sort((a, b) => a - b);
		const out: (number | null)[] = [];
		for (const i of sorted) {
			const prev = out[out.length - 1];
			if (typeof prev === 'number' && i - prev > 1) out.push(null);
			out.push(i);
		}
		return out;
	});

	// ---------------------------------------------------------------------------
	// Media viewer
	// ---------------------------------------------------------------------------

	/** Map a clicked attachment (index within the rendered first-4) to its image index. */
	function imageIndexOf(mediaIndex: number): number {
		return allMedia.slice(0, mediaIndex + 1).filter((m) => m.type === 'image').length - 1;
	}

	function openViewerAt(mediaIndex: number) {
		viewerStart = Math.max(0, imageIndexOf(mediaIndex));
		viewerOpen = true;
	}

	/**
	 * The thumbnail the viewer's flight starts from and returns to. Read by
	 * `MediaViewer` at open AND close time (the lake may have scrolled), so it
	 * resolves the live element each call rather than a cached rect.
	 */
	function mediaOrigin(imageIndex: number): Element | null {
		return frontFaceEl?.querySelector(`[data-media-image-index="${imageIndex}"]`) ?? null;
	}

	// ---------------------------------------------------------------------------
	// Comments: context.descendants (single-flight cached) → 1-3 preview + facepile
	// ---------------------------------------------------------------------------

	// Fetch the thread context lazily: only for cards the server says have
	// replies, and only once the card nears the viewport. Fetching on mount for
	// every card cost one request per status (40 per timeline page) and burned
	// through small rate limits (GoToSocial: 300 / 5 min). The trade-off: a
	// Mastodon post that under-reports `replies_count: 0` shows no preview on
	// the card, the detail page still loads the full thread. Detail mode skips
	// it entirely: `/statuses/[id]` renders the replies itself.
	// Uses `target.id` (the original, not the reblog wrapper) so a boosted post
	// previews its original's comments and facepile.
	let nearViewport = $state(false);
	$effect(() => {
		if (!browser || !$auth.accessToken) return;
		if (detailMode || isRemote || target.replies_count <= 0) return;
		if (!nearViewport || commentsLoaded) return;
		commentsLoaded = true;
		commentsLoading = true;
		void loadContext(target.id).then((context) => {
			commentsLoading = false;
			if (!context) return;
			descendants = [...context.descendants].sort(
				(a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
			);
		});
	});

	/** Flip `nearViewport` once the card comes within reach; one-shot. */
	function observeNearViewport(node: HTMLElement): { destroy: () => void } {
		if (!browser) return { destroy: () => {} };
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					observer.disconnect();
					nearViewport = true;
				}
			},
			{ rootMargin: '240px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	/** Most recent first for the preview: the last 3 comments, newest at the top
	 *  (visual-review #14: previously listed oldest→newest). */
	const recentComments = $derived(descendants.slice(-3).reverse());
	/** Trust the fetched thread over the server's count (0-but-replies fallback). */
	const replyCount = $derived(Math.max(target.replies_count, descendants.length));
	/**
	 * Honest summary gate (issue #58): remote-provenance (Lemmy) threads are
	 * never fetched, so the server count alone must never render a header
	 * the UI cannot back up, so gate on fetched reality when remote.
	 */
	const showCommentsSummary = $derived(
		detailMode ? false : isRemote ? descendants.length > 0 : replyCount > 0
	);
	/** Up to 5 distinct commenter avatars, most recent commenters first.
	 *  Reverse the (oldest→newest) list, then keep the FIRST occurrence per
	 *  account: i.e. that account's most recent comment: so dedupe keeps the
	 *  newest appearance and recency order is meaningful, not approximate. */
	const facepile = $derived(
		[...new Map([...descendants].reverse().map((d) => [d.account.id, d.account])).values()].slice(0, 5)
	);

	// ---------------------------------------------------------------------------
	// Boosters (issue #101): one pile per post, one card, many faces
	// ---------------------------------------------------------------------------

	/**
	 * Subscribed, not read once: the pile fills from a later page, from the
	 * stream, and from the one `reblogged_by` request below, and every card
	 * holding that post has to see it.
	 */
	const boosterPileByPost = $derived($boosterPiles);
	/** The post's own `uri`: a boost wrapper has a different one (see $lib/boosters). */
	const postKey = $derived(boosterKey(status));
	/**
	 * Every booster known for this post, or just this card's own booster when
	 * nothing collected it (a detail page, a notification, a permalink): the line
	 * never goes blank on a boost.
	 */
	const boosters = $derived.by(() => {
		const known = postKey ? (boosterPileByPost.get(postKey)?.accounts ?? []) : [];
		if (known.length > 0) return known;
		return status.reblog ? [status.account] : [];
	});
	const boosterFaces = $derived(boosters.slice(0, BOOSTER_FACES));
	const boosterOverflow = $derived(Math.max(0, boosters.length - BOOSTER_FACES));

	/**
	 * Fill the pile from `GET /statuses/:id/reblogged_by` once the card is near
	 * the viewport, once per post for the session. Lazy for the same reason the
	 * thread preview is: one request per card would be 40 per timeline page on a
	 * boosted feed. `fillBoosters` marks the pile before it asks, so a scroll-back
	 * or a remount cannot refetch, and the request is `background` priority so a
	 * tight budget sheds it instead of the page.
	 */
	$effect(() => {
		if (!browser || !$auth.accessToken) return;
		if (detailMode || !isReblog || !nearViewport) return;
		if (!postKey || boostersAsked(postKey)) return;
		void fillBoosters(status);
	});

	async function postComment(): Promise<void> {
		if (isRemote) return;
		const text = commentText.trim();
		if (!text || commentPosting) return;
		commentPosting = true;
		try {
			const created = await postStatus({
				status: text,
				visibility: target.visibility,
				in_reply_to_id: target.id
			});
			descendants = [...descendants, created].sort(
				(a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
			);
			commentText = '';
			commentExpanded = false;
		} catch {
			// keep the draft so the user can retry
		} finally {
			commentPosting = false;
		}
	}

	// ---------------------------------------------------------------------------
	// Bookmark / menu / account popover
	// ---------------------------------------------------------------------------

	async function toggleBookmark(): Promise<void> {
		if (bookmarkBusy || isRemote) return;
		bookmarkBusy = true;
		const prev = bookmarked;
		bookmarked = !prev;
		try {
			const updated = prev ? await unbookmarkStatus(target.id) : await bookmarkStatus(target.id);
			bookmarked = Boolean(updated.bookmarked);
		} catch {
			bookmarked = prev;
		} finally {
			bookmarkBusy = false;
		}
	}

	function toggleMenu(event: Event) {
		event.stopPropagation();
		menuOpen = !menuOpen;
		menuConfirming = null;
	}

	/** Close the menu on any outside click (attached once via <svelte:window>). */
	function onOutsideClick(event: MouseEvent) {
		const el = event.target as HTMLElement | null;
		if (bandageOpen && !el?.closest('.bandage-stack')) bandageOpen = false;
		if (!menuOpen) return;
		if (el?.closest('.menu-wrap')) return;
		// The dropdown is portalled to <body>, so it is no longer a descendant of
		// .menu-wrap. composedPath() is fixed at dispatch time and stays valid even
		// if the clicked item is swapped out of the DOM before this runs.
		if (menuDropdownEl && event.composedPath().includes(menuDropdownEl)) return;
		menuOpen = false;
		menuConfirming = null;
	}

	let noticeTimer: ReturnType<typeof setTimeout> | null = null;

	/** Show a transient success/error notice in the card, auto-dismissing. */
	function showNotice(kind: 'success' | 'error', text: string) {
		cardNotice = { kind, text };
		if (noticeTimer) clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => {
			cardNotice = null;
			noticeTimer = null;
		}, 4000);
	}

	async function runMenuAction(
		action: 'edit' | 'delete' | 'mute' | 'block' | 'report' | 'copy-link' | 'open-new-tab'
	): Promise<void> {
		switch (action) {
			case 'delete': {
				if (!menuConfirming) {
					menuConfirming = 'delete';
					return;
				}
				menuOpen = false;
				menuConfirming = null;
				try {
					await deleteStatus(target.id);
					showNotice('success', $t(I18nTags.statusCard.delete_success));
				} catch {
					showNotice('error', $t(I18nTags.statusCard.action_failed));
				}
				break;
			}
			case 'mute':
				menuOpen = false;
				try {
					if (statusMuted) {
						await unmuteStatus(target.id);
						settings.unmuteStatus(target.id);
						statusMuted = false;
						showNotice('success', $t(I18nTags.statusCard.unmute_success));
					} else {
						await muteStatus(target.id);
						settings.muteStatus(target.id);
						statusMuted = true;
						showNotice('success', $t(I18nTags.statusCard.mute_success));
					}
				} catch {
					showNotice('error', $t(I18nTags.statusCard.action_failed));
				}
				break;
			case 'block':
				menuOpen = false;
				try {
					await blockAccount(target.account.id);
					showNotice('success', $t(I18nTags.statusCard.block_success));
				} catch {
					showNotice('error', $t(I18nTags.statusCard.action_failed));
				}
				break;
			case 'edit':
				// No edit dialog yet, composing an edit of an existing status is a follow-up.
				menuOpen = false;
				break;
			case 'report':
				// No report dialog yet, follow-up (the status page links there too).
				menuOpen = false;
				break;
			case 'copy-link': {
				menuOpen = false;
				// Prefer the canonical remote permalink (https://<instance>/@user/<id>);
				// fall back to the in-app route for local-only statuses.
				const remote = target.url || target.uri;
				const url = remote || (browser ? new URL(detailHref, window.location.href).href : detailHref);
				await copyText(url);
				showNotice('success', $t(I18nTags.statusCard.link_copied));
				break;
			}
			case 'open-new-tab':
				menuOpen = false;
				if (browser) window.open(detailHref, '_blank', 'noopener');
				break;
		}
	}

	function openPersonMenu(account: Entity.Account, event: Event) {
		event.preventDefault();
		event.stopPropagation();
		personAccount = account;
	}

	/** Raw display name as plain text (for clipboard/tooltips). */
	function plainAccountName(account: Entity.Account): string {
		const raw = account.display_name || account.username;
		if (!browser) return raw;
		const div = document.createElement('div');
		div.innerHTML = raw;
		return div.textContent ?? raw;
	}

	async function copyText(text: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			// clipboard unavailable, ignore silently
		}
	}

	function copyPerson(what: 'name' | 'handle' | 'full-handle') {
		if (!personAccount) return;
		if (what === 'name') void copyText(plainAccountName(personAccount));
		else if (what === 'handle') void copyText(`@${personAccount.acct}`);
		else void copyText(fullFediverseHandle(personAccount.acct, personAccount.url));
	}

	function writePostMentioning(account: Entity.Account) {
		personAccount = null;
		mentionTarget = account;
		mentionOpen = true;
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -- the card is only
     interactive (role/tabindex) when `navigable`; static analysis can't
     resolve the conditional, so the guard is intentional. -->
<div class="perspective packer-fill" use:observeNearViewport>
<div
	class="flip-inner packer-fill"
	class:flipped={flipped}
	style:transition={flipTransition}
	bind:this={flipInnerEl}
>
<!-- FRONT face: the card -->
<div
	class="status-card packer-fill {chrome === 'flat'
		? 'status-card--flat'
		: 'card-surface card-surface--interactive'} flip-face flip-front"
	class:navigable
	class:detail={detailMode}
	data-rail={rail ?? undefined}
	role={navigable ? 'button' : undefined}
	tabindex={navigable ? 0 : undefined}
	aria-label={navigable ? $t(I18nTags.statusCard.open_status_detail) : undefined}
	onclick={onCardClick}
	onkeydown={onCardKeydown}
	bind:this={frontFaceEl}
	inert={flipped}
>
	{#if isReblog}
		<div class="boosted" data-no-nav>
			<span class="boosted-text">{$t(I18nTags.statusCard.boosted_by_prefix)}</span>
			<div class="facepile boosted-facepile">
				{#each boosterFaces as account (account.url || account.acct)}
					<button
						class="facepile-avatar booster-face"
						type="button"
						title={plainAccountName(account)}
						aria-label={`${$t(I18nTags.statusCard.open_profile)}: ${plainAccountName(account)}`}
						onclick={(e) => openPersonMenu(account, e)}
					>
						<img src={account.avatar} alt="" />
					</button>
				{/each}
				{#if boosterOverflow > 0}
					<span class="booster-overflow">+{boosterOverflow}</span>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Card menu: the 2013 chevron, pinned to the card corner (above any
	     "Boosted by" row), so it is positioned against .status-card. -->
	<div class="corner">
		<div class="menu-wrap">
			<button
				class="menu-btn"
				type="button"
				aria-label={$t(I18nTags.statusCard.more_options)}
				aria-haspopup="true"
				aria-expanded={menuOpen}
				onclick={toggleMenu}
				bind:this={menuBtnEl}
			>
				<span class="material-symbols-outlined menu-icon">expand_more</span>
			</button>
			{#if menuOpen}
				<div
					class="menu-dropdown"
					role="menu"
					bind:this={menuDropdownEl}
					use:anchored={{ anchor: () => menuBtnEl, placement: 'bottom-right', gap: 4 }}
				>
					<!-- Common actions for every card (visual-review #18). -->
					<button class="menu-item" type="button" role="menuitem" onclick={() => void runMenuAction('copy-link')}>
						<span class="material-symbols-outlined menu-item-icon">link</span>
						{$t(I18nTags.statusCard.menu_copy_link)}
					</button>
					<button class="menu-item" type="button" role="menuitem" onclick={() => runMenuAction('open-new-tab')}>
						<span class="material-symbols-outlined menu-item-icon">open_in_new</span>
						{$t(I18nTags.statusCard.menu_open_in_new_tab)}
					</button>
					<button
						class="menu-item"
						type="button"
						role="menuitem"
						onclick={() => {
							menuOpen = false;
							void toggleBookmark();
						}}
					>
						<span class="material-symbols-outlined menu-item-icon">bookmark</span>
						{$t(bookmarked ? I18nTags.statusCard.menu_unbookmark : I18nTags.statusCard.menu_bookmark)}
					</button>
					{#if isOwnPost}
						<button class="menu-item" type="button" role="menuitem" onclick={() => runMenuAction('edit')}>
							<span class="material-symbols-outlined menu-item-icon">edit</span>
							{$t(I18nTags.statusCard.menu_edit)}
						</button>
						{#if menuConfirming === 'delete'}
							<div class="menu-confirm">
								<span class="menu-confirm-text">{$t(I18nTags.statusCard.confirm_delete)}</span>
								<div class="menu-confirm-actions">
									<button class="menu-confirm-btn" type="button" onclick={() => (menuConfirming = null)}>
										{$t(I18nTags.statusCard.cancel_comment)}
									</button>
									<button
										class="menu-confirm-btn danger"
										type="button"
										onclick={() => runMenuAction('delete')}
									>
										{$t(I18nTags.statusCard.menu_delete)}
									</button>
								</div>
							</div>
						{:else}
							<button class="menu-item menu-item-danger" type="button" role="menuitem" onclick={() => runMenuAction('delete')}>
								<span class="material-symbols-outlined menu-item-icon">delete</span>
								{$t(I18nTags.statusCard.menu_delete)}
							</button>
						{/if}
					{:else}
						<button class="menu-item" type="button" role="menuitem" onclick={() => runMenuAction('mute')}>
							<span class="material-symbols-outlined menu-item-icon">volume_off</span>
							{$t(statusMuted ? I18nTags.statusCard.menu_unmute : I18nTags.statusCard.menu_mute)}
						</button>
						<button class="menu-item" type="button" role="menuitem" onclick={() => runMenuAction('block')}>
							<span class="material-symbols-outlined menu-item-icon">block</span>
							{$t(I18nTags.statusCard.menu_block)}
						</button>
						<button class="menu-item" type="button" role="menuitem" onclick={() => runMenuAction('report')}>
							<span class="material-symbols-outlined menu-item-icon">flag</span>
							{$t(I18nTags.statusCard.menu_report)}
						</button>
					{/if}
				</div>
			{/if}
		</div>
	</div>
	<header class="status-header">
		<div class="status-header-top">
			<div class="person-hit" bind:this={personHitEl}>
				<button
					class="avatar-link avatar-btn"
					type="button"
					aria-label={$t(I18nTags.statusCard.open_profile)}
					onclick={(e) => openPersonMenu(target.account, e)}
				>
					<img class="avatar" src={avatar} alt="" />
				</button>
				<div class="status-meta">
					<button
						class="display-name"
						type="button"
						onclick={(e) => openPersonMenu(target.account, e)}
					>
						{@html displayName}
					</button>
					<div class="sub-meta">
						<span class="visibility secondary-read-text-color">{visibilityLabel}</span>
						<span class="time-sep secondary-read-text-color">·</span>
						<time
							class="created-at secondary-read-text-color"
							datetime={target.created_at}
							title={fullDate}
						>
							<a href={detailHref} onclick={(e) => e.stopPropagation()}>{createdAt}</a>
						</time>
						{#if target.edited_at}
							<span class="edited-marker secondary-read-text-color">
								{$t(I18nTags.statusCard.edited)}
							</span>
						{/if}
					</div>
				</div>
				{#if personAccount}
					{@const acct = personAccount}
					<Popover
						onclose={() => (personAccount = null)}
						anchor={() => personHitEl}
						placement="bottom-left"
						gap={6}
					>
						<div class="person-card">
							<div class="person-header">
								<img class="person-avatar" src={acct.avatar} alt="" />
								<div class="person-identity">
									<span class="person-name">
										{@html sanitizeHtml(acct.display_name || acct.username)}
									</span>
									<span class="person-handle">@{acct.acct}</span>
								</div>
							</div>
							<div class="person-actions">
								<a
									class="person-action"
									href={`/accounts/${encodeURIComponent(acct.acct)}`}
									onclick={() => (personAccount = null)}
								>
									<span class="material-symbols-outlined person-action-icon">person</span>
									{$t(I18nTags.statusCard.open_profile)}
								</a>
								<button class="person-action" type="button" onclick={() => copyPerson('name')}>
									<span class="material-symbols-outlined person-action-icon">content_copy</span>
									{$t(I18nTags.statusCard.copy_name)}
								</button>
								<button class="person-action" type="button" onclick={() => copyPerson('handle')}>
									<span class="material-symbols-outlined person-action-icon">alternate_email</span>
									{$t(I18nTags.statusCard.copy_handle)}
								</button>
								<button class="person-action" type="button" onclick={() => copyPerson('full-handle')}>
									<span class="material-symbols-outlined person-action-icon">language</span>
									{$t(I18nTags.statusCard.copy_full_handle)}
								</button>
								<button
									class="person-action"
									type="button"
									onclick={() => writePostMentioning(acct)}
								>
									<span class="material-symbols-outlined person-action-icon">edit</span>
									{$t(I18nTags.statusCard.write_post_mentioning)}
								</button>
							</div>
						</div>
					</Popover>
				{/if}
			</div>
		</div>
	</header>

	<!-- Floated so the post text wraps beside the stack; pulled up level
	     with the name row (see .bandage-stack). -->
		{#if bandageTags.length > 0}
			<div
				class="bandage-stack"
				role="group"
				class:open={bandageOpen}
				bind:this={bandageEl}
				onpointerenter={measureBandageColumns}
				onfocusin={measureBandageColumns}
			>
				{#snippet bandageTab(tag: string)}
					<button
						class="bandage"
						type="button"
						aria-expanded={flipped && tag === bandageTag}
						aria-label={$t(I18nTags.statusCard.hashtag_flip_aria, { tag })}
						title={$t(I18nTags.statusCard.hashtag_flip_aria, { tag })}
						onclick={(event) => flipToTag(tag, event)}
					>
						#{tag}
					</button>
				{/snippet}
				{@render bandageTab(bandageTags[0])}
				{#if bandageTags.length > 1}
					<!-- The rest hang below the lead on hover/focus, over the post,
					     so they never make the card taller. -->
					<div class="bandage-more">
						{#each bandageColumns as column, index (index)}
							<div class="bandage-column">
								{#each column as tag (tag)}
									{@render bandageTab(tag)}
								{/each}
							</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

	{#if cardNotice}
		<div class="card-notice card-notice-{cardNotice.kind}" role="status">
			{cardNotice.text}
		</div>
	{/if}

	{#if target.spoiler_text}
		<div class="spoiler">
			<span class="spoiler-text">{@html spoilerText}</span>
			<button
				class="spoiler-toggle secondary-theme-text-color"
				type="button"
				bind:this={spoilerToggleEl}
				onclick={toggleSpoiler}
			>
				{$t(spoilerRevealed ? I18nTags.statusCard.hide_content_now : I18nTags.statusCard.show_content_now)}
			</button>
		</div>
	{/if}

	{#if target.content}
		<div class="content" class:clamped={clampable && !contentExpanded}>
			<!-- No whitespace around the body: `.content` is `pre-wrap`, so a
			     stray text node would add a blank line above the post. -->
			<div class="content-body-wrap"><div
				class="content-body"
				class:redacted
				id={contentBodyId}
				bind:this={contentBodyEl}
				inert={redacted}
				aria-hidden={redacted}
			>{@html content}</div>{#if redacted}<button
				class="redact-overlay"
				type="button"
				aria-label={$t(I18nTags.statusCard.show_content_now)}
				title={$t(I18nTags.statusCard.show_content_now)}
				onclick={revealSpoilerFromBody}
			></button>{/if}</div>
			{#if clampable && contentOverflows}
				<button
					class="content-toggle spoiler-toggle secondary-theme-text-color"
					type="button"
					aria-expanded={contentExpanded}
					aria-controls={contentBodyId}
					onclick={toggleContentExpanded}
				>
					{$t(contentExpanded ? I18nTags.statusCard.collapse_post : I18nTags.statusCard.expand_post)}
				</button>
			{/if}
		</div>
	{/if}

	{#if placeLink}
		<PlaceCard link={placeLink} />
	{/if}

	<!-- Leveling (#185): when the packer stretches this card to meet a wide
	     tile, the extra height opens here, between the words and the media,
	     not under the action bar. Zero height otherwise. -->
	<div class="packer-gap" aria-hidden="true"></div>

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

	{#if videoCard}
		<div class="video-card-slot">
			<VideoCard video={videoCard} variant="inline" />
		</div>
	{/if}

	{#if mediaList.length > 0}
		<div
			class="media media-{mediaCount}"
			class:multi={mediaCount > 1}
			class:sensitive-hidden={showSensitiveCover}
			data-no-nav
		>
			{#if showSensitiveCover}
				<div class="sensitive-cover" role="button" tabindex="0"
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
			{#if target.sensitive && !showSensitiveCover}
				<button class="re-censor" type="button" onclick={hideSensitive}>
					{$t(I18nTags.statusCard.hide_again)}
				</button>
			{/if}
			{#if mediaOverflow > 0}
				<span class="media-more-badge" title={$t(I18nTags.statusCard.more_media_title, { count: mediaOverflow })}>
					{$t(I18nTags.statusCard.more_media, { count: mediaOverflow })}
				</span>
			{/if}
			{#each mediaList as media, i (media.id)}
				{#if media.type === 'image'}
					{@const mediaLabel = media.description
						? $t(I18nTags.statusCard.open_media_desc, { desc: media.description })
						: $t(I18nTags.statusCard.open_media)}
					{@const openMedia = () => openViewerAt(i)}
					<div class="media-item-wrap" class:has-alt={Boolean(media.description)}>
						<img
							class="media-item"
							class:single={mediaCount === 1}
							src={media.url}
							alt={media.description ?? ''}
							loading="lazy"
							data-media-image-index={imageIndexOf(i)}
							style:aspect-ratio={mediaCount === 1 ? mediaAspect(media) : undefined}
						/>
						{#if !showSensitiveCover}
							<button
								class="media-open-btn"
								type="button"
								aria-label={mediaLabel}
								onclick={(e) => {
									e.stopPropagation();
									openMedia();
								}}
							></button>
						{/if}
						{#if media.description}
							<span class="media-hover-caption">
								<span class="media-hover-label">{$t(I18nTags.statusCard.alt)}: </span>
								{media.description}
							</span>
						{/if}
						{#if !media.description}
							{#if isOwnPost}
								<a
									class="alt-badge no-alt"
									href={detailHref}
									onclick={(e) => e.stopPropagation()}
									title={$t(I18nTags.statusCard.no_alt_tooltip_own)}
								>
									{$t(I18nTags.statusCard.no_alt)}
								</a>
							{:else}
								<span class="alt-badge no-alt" title={$t(I18nTags.statusCard.no_alt_tooltip)}>
									{$t(I18nTags.statusCard.no_alt)}
								</span>
							{/if}
						{/if}
					</div>
				{:else if media.type === 'video'}
					<VideoPlayer
						{media}
						single={mediaCount === 1}
						aspect={mediaAspect(media) ?? '16 / 9'}
					/>
				{:else if media.type === 'gifv'}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video
						class="media-item"
						class:single={mediaCount === 1}
						src={media.url}
						playsinline
						autoplay
						loop
						muted
						preload="auto"
						aria-label={media.description ?? undefined}
						style:aspect-ratio={mediaCount === 1 ? (mediaAspect(media) ?? '16 / 9') : undefined}
					></video>
				{:else if media.type === 'audio'}
					<audio class="media-item" class:single={mediaCount === 1} src={media.url} controls preload="metadata"></audio>
				{/if}
			{/each}
		</div>
	{/if}


	<footer class="action-bar">
		<!-- +1 (favourite): own fave = brand red bg white text, others = white bg dark text -->
		<button
			class="action-btn plus-one"
			class:faved={favourited}
			type="button"
			aria-pressed={favourited}
			aria-label={$t(I18nTags.statusCard.favourite)}
			disabled={favouriteBusy || isRemote}
			title={isRemote ? remoteHint : favouriteLabel}
			onclick={toggleFavourite}
			bind:this={favouriteBtnEl}
		>
			<!-- The sign stays put; only the digits roll, inside a window held in
			     `ch` so a 9→10 change does not shift the action bar sideways. -->
			<span class="plus-label" aria-hidden="true"
				><span class="plus-sign">+</span><span
					class="plus-count"
					class:roll-up={favouriteRoll === 'up'}
					class:roll-down={favouriteRoll === 'down'}
					style:--count-digits={favouriteCountDigits}
					>{#key displayedFavourites}<span class="plus-digit">{displayedFavourites}</span
					>{/key}</span
				></span
			>
		</button>

		<!-- Repost -->
		{#if canBoost}
			<button
				class="action-btn repost-btn"
				class:boosted={reblogged}
				type="button"
				aria-pressed={reblogged}
				aria-label={$t(I18nTags.statusCard.boost)}
				disabled={reblogBusy || isRemote}
				title={isRemote ? remoteHint : boostLabel}
				onclick={toggleReblog}
				bind:this={boostBtnEl}
			>
				<span class="material-symbols-outlined action-icon">repeat</span>
			</button>
		{/if}

		<!-- Inline comment: part of the one-line bar (+1 · reshare · input ·
		     bookmark) until focused, per #53. -->
		{#if !commentExpanded}
			<input
				class="comment-input"
				type="text"
				name="comment"
				aria-label={$t(I18nTags.statusCard.add_a_comment)}
				placeholder={$t(I18nTags.statusCard.add_a_comment)}
				title={isRemote ? remoteHint : undefined}
				disabled={isRemote}
				onfocus={(e) => {
					e.stopPropagation();
					commentExpanded = true;
				}}
				onclick={(e) => e.stopPropagation()}
				readonly
			/>
		{/if}

		<!-- Bookmark far right -->
		<button
			class="action-btn bookmark-btn"
			class:bookmarked
			type="button"
			disabled={bookmarkBusy || isRemote}
			aria-label={isRemote ? remoteHint : $t(I18nTags.statusCard.bookmark_aria)}
			title={isRemote ? remoteHint : $t(I18nTags.statusCard.bookmark_aria)}
			onclick={(e) => {
				e.stopPropagation();
				void toggleBookmark();
			}}
		>
			<span class="material-symbols-outlined action-icon">
				{bookmarked ? 'bookmark' : 'bookmark_border'}
			</span>
		</button>
		<!-- The roll's audible equivalent. Empty until the count first changes, so
		     a freshly rendered timeline does not announce every card. -->
		<span class="sr-only" aria-live="polite"
			>{favouriteRoll
				? $t(I18nTags.statusCard.favourites_count, { count: displayedFavourites })
				: ''}</span
		>
	</footer>

	<!-- Composer, only while composing: the action bar stays one line
	     (`+1 · reshare · bookmark`) and the textarea + Post/Cancel drop to a
	     full-width row below it (#53, visual-review #13). -->
	{#if commentExpanded}
		<div class="comment-inline">
			<div class="comment-expanded">
				<textarea
					class="comment-textarea"
					name="comment"
					aria-label={$t(I18nTags.statusCard.add_a_comment)}
					placeholder={$t(I18nTags.statusCard.add_a_comment)}
					bind:value={commentText}
					onclick={(e) => e.stopPropagation()}
					onkeydown={(e) => {
						e.stopPropagation();
						if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void postComment();
					}}
				></textarea>
				<div class="comment-actions">
					<button
						class="comment-post-btn"
						type="button"
						disabled={!commentText.trim() || commentPosting}
						onclick={() => void postComment()}
					>
						{commentPosting
							? $t(I18nTags.statusCard.comment_posting)
							: $t(I18nTags.statusCard.post_comment)}
					</button>
					<button class="comment-cancel-btn" type="button" onclick={(e) => {
						e.stopPropagation();
						commentExpanded = false;
						commentText = '';
					}}>
						{$t(I18nTags.statusCard.cancel_comment)}
					</button>
				</div>
			</div>
		</div>
	{/if}

	<!-- Comments summary (PostAnatomy §6), comments count + facepile on the right.
	     Hidden in detail mode: the /statuses/[id] route renders Replies (N) itself (#6). -->
	{#if showCommentsSummary}
		<div class="comments-summary">
			<div class="comments-header">
				<button
					class="comments-toggle"
					type="button"
					aria-expanded={commentsExpanded}
					aria-label={$t(I18nTags.statusCard.comments_aria)}
					onclick={(e) => {
						e.stopPropagation();
						commentsExpanded = !commentsExpanded;
						void syncFlipHeight();
					}}
				>
					<span class="comments-count">{$t(I18nTags.statusCard.n_comments, { count: replyCount })}</span>
					<span class="material-symbols-outlined comments-expand-icon">
						{commentsExpanded ? 'expand_less' : 'expand_more'}
					</span>
				</button>
				{#if facepile.length > 0}
					<div class="facepile">
						{#each facepile as account (account.id)}
							<a
								class="facepile-avatar"
								href={`/accounts/${encodeURIComponent(account.acct)}`}
								onclick={(e) => e.stopPropagation()}
								title={plainAccountName(account)}
							>
								<img src={account.avatar} alt="" />
							</a>
						{/each}
					</div>
				{/if}
			</div>
			{#if commentsExpanded}
				<div class="comments-preview">
					{#if commentsLoading && recentComments.length === 0}
						<p class="comments-hint">{$t(I18nTags.statusCard.loading_comments)}</p>
					{:else if recentComments.length === 0}
						<p class="comments-hint">{$t(I18nTags.statusCard.no_comments_yet)}</p>
					{:else}
						{#each recentComments as comment (comment.id)}
							<div class="comment-row">
								<a
									class="comment-avatar-link"
									href={`/accounts/${encodeURIComponent(comment.account.acct)}`}
									onclick={(e) => e.stopPropagation()}
								>
									<img class="comment-avatar" src={comment.account.avatar} alt="" />
								</a>
								<div class="comment-body">
									<div class="comment-meta">
										<span class="comment-author">
											{@html sanitizeHtml(comment.account.display_name || comment.account.username)}
										</span>
										<span class="comment-time secondary-read-text-color">
											{getFromNowTime(comment.created_at)}
										</span>
									</div>
									<p class="comment-text">{@html sanitizeHtml(comment.content)}</p>
								</div>
							</div>
						{/each}
						<a class="view-all-link" href={detailHref} onclick={(e) => e.stopPropagation()}>
							{$t(I18nTags.statusCard.view_all_comments, { count: replyCount })}
						</a>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>
<!-- BACK face: hashtag carousel (bandage flip only) -->
{#if flipped && bandageTag}
	<div
		class="flip-face flip-back dialog-theme-bg-color"
		bind:this={backFaceEl}
		tabindex="-1"
		role="region"
		aria-label={$t(I18nTags.statusCard.hashtag_view)}
	>
		<div class="hashtag-back-header">
			<button
				class="hashtag-back-close"
				type="button"
				aria-label={$t(I18nTags.statusCard.close_hashtag_view)}
				title={$t(I18nTags.statusCard.close_hashtag_view)}
				onclick={flipBackFromHashtag}
			>
				<span class="material-symbols-outlined">close</span>
			</button>
			<a
				class="hashtag-back-title"
				href={`/tags/${encodeURIComponent(bandageTag)}`}
				onclick={(e) => e.stopPropagation()}
			>
				#{bandageTag}
			</a>
			{#if relatedTags.length > 0}
				<div class="hashtag-back-related">
					<span class="related-label">{$t(I18nTags.statusCard.also_related)}</span>
					{#each relatedTags as relatedTag (relatedTag)}
						<a href={`/tags/${encodeURIComponent(relatedTag)}`} onclick={(e) => e.stopPropagation()}>
							#{relatedTag}
						</a>
					{/each}
				</div>
			{/if}
		</div>
		<div class="hashtag-back-carousel">
			{#if hashLoading && hashPosts.length === 0}
				<p class="hashtag-back-hint">{$t(I18nTags.statusCard.hashtag_loading)}</p>
			{:else if hashPosts.length === 0}
				<p class="hashtag-back-hint">{$t(I18nTags.statusCard.hashtag_empty, { tag: bandageTag })}</p>
			{:else}
				{@const post = hashPosts[Math.min(hashIndex, hashPosts.length - 1)]}
				{#if hashPosts.length > 1}
					<button
						class="carousel-arrow prev"
						type="button"
						aria-label={$t(I18nTags.statusCard.prev_post)}
						onclick={hashPrev}
					>
						<span class="material-symbols-outlined">chevron_left</span>
					</button>
					<button
						class="carousel-arrow next"
						type="button"
						aria-label={$t(I18nTags.statusCard.next_post)}
						onclick={hashNext}
					>
						<span class="material-symbols-outlined">chevron_right</span>
					</button>
				{/if}
				<div class="carousel-post">
					<div class="carousel-post-header">
						<img class="carousel-avatar" src={post.account.avatar} alt="" />
						<div class="carousel-post-meta">
							<span class="carousel-author">
								{@html sanitizeHtml(post.account.display_name || post.account.username)}
							</span>
							<span class="carousel-time secondary-read-text-color">
								{getFromNowTime(post.created_at)}
							</span>
						</div>
						<a
							class="carousel-open"
							href={`/statuses/${post.id}`}
							onclick={(e) => e.stopPropagation()}
							title={$t(I18nTags.statusCard.open_status_detail)}
						>
							<span class="material-symbols-outlined">open_in_new</span>
						</a>
					</div>
					<p class="carousel-content">{@html sanitizeHtml(post.content)}</p>
					{#each post.media_attachments as attachment (attachment.id)}
						{#if attachment.type === 'image'}
							<img
								class="carousel-image"
								src={attachment.url}
								alt={attachment.description ?? ''}
								loading="lazy"
								onload={() => void syncFlipHeight()}
							/>
						{/if}
					{/each}
				</div>
			{/if}
		</div>
		{#if hashPosts.length > 1}
			<div class="carousel-dots">
				{#each pagerDots as dot, idx (idx)}
					{#if dot === null}
						<span class="carousel-dot-ellipsis">…</span>
					{:else}
						<button
							class="carousel-dot"
							class:active={dot === hashIndex}
							type="button"
							aria-label={$t(I18nTags.statusCard.hashtag_view) + ` ${dot + 1}`}
							onclick={() => {
								hashIndex = dot;
								void syncFlipHeight();
							}}
						></button>
					{/if}
				{/each}
			</div>
		{/if}
	</div>
{/if}
</div>
</div>

<svelte:window onkeydown={onWindowKeydown} onclick={onOutsideClick} onresize={() => void syncFlipHeight()} />

<ComposeDialog
	open={replyOpen}
	in_reply_to_id={replyTarget?.id}
	presetMentions={replyTarget ? buildReplyMentions(replyTarget) : []}
	onclose={() => (replyOpen = false)}
/>

<ComposeDialog
	open={mentionOpen}
	presetMentions={mentionTarget ? [mentionTarget.acct.replace(/^@/, '')] : []}
	onclose={() => (mentionOpen = false)}
/>

<MediaViewer
	open={viewerOpen}
	media={allMedia}
	startIndex={viewerStart}
	origin={mediaOrigin}
	onclose={() => (viewerOpen = false)}
/>

<style>
	/* ---- flip perspective (from Ref/mocks/stream/thread.html) ---- */
	.perspective {
		perspective: 1200px;
	}
	.flip-inner {
		position: relative;
		transform-style: preserve-3d;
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
	@media (prefers-reduced-motion: reduce) {
		/* Inline transition carries the FLIP token; !important wins over it. */
		.flip-inner,
		.flip-inner.flipped {
			transition: none !important;
		}
	}

	/* ---- stream card tokens ---- */
	/* Chrome comes from `.card-surface` (theme.css, issue #105); this rule keeps
	   only what is the status card's role. */
	.status-card {
		/* visible (not hidden): the menu dropdown + person popover anchor inside
		   the card and must be able to hang below it; media clips itself. */
		overflow: visible;
	}

	/* Embedded, chrome-less variant (issue #126): the surface around it already
	   has a hairline and a rest shadow, so a second one reads as tiles on tiles.
	   Padding, media bands and the hover-free interior stay the card's role. */
	.status-card--flat {
		border: none;
		border-radius: 0;
		background: transparent;
		box-shadow: none;
	}

	/* The catch-up rail (#179) is a Cap rule: 3px on the top edge, which already
	   means "what kind of card this is" (the profile About cards). The left edge
	   is the Flag rule (warning) and stays free. Square top corners so the rule
	   meets the edge flat. */
	.status-card[data-rail] {
		border-top-width: 3px;
		border-top-style: solid;
		border-radius: 0 0 2px 2px;
	}
	.status-card[data-rail='reply'] {
		border-top-color: var(--accent-orange);
	}
	.status-card[data-rail='boost'] {
		border-top-color: var(--accent-purple);
	}

	.status-card.navigable {
		cursor: pointer;
	}

	/* Transient feedback for destructive menu actions (delete/mute/block). */
	.card-notice {
		position: absolute;
		top: 8px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 80;
		padding: 5px 12px;
		border-radius: 2px;
		font-size: var(--type-small-size);
		font-weight: 400;
		white-space: nowrap;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
	}
	.card-notice-success {
		background: var(--success);
		color: var(--alternate-text);
	}
	.card-notice-error {
		background: var(--error);
		color: var(--alternate-text);
	}

	.boosted {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: var(--type-small-size);
		padding: 12px 16px 0;
	}
	/* Boosters as faces (issue #101): the same pile the comments header uses, so
	   "who shared this" and "who replied" read as the same kind of evidence. */
	.boosted-facepile {
		margin-left: 2px;
	}
	.booster-face {
		padding: 0;
		background: transparent;
		cursor: pointer;
		font-family: var(--font-family);
	}
	.facepile-avatar.booster-face img {
		/* Deeper than the comments facepile's 22px, and specific enough to win
		   over it wherever the rules land in the file. */
		width: 20px;
		height: 20px;
	}
	.booster-overflow {
		margin-left: 6px;
		color: var(--secondary-text);
		font-weight: 400;
	}

	/* ---- header ----
	   One row, as in the 2013 card (Reading and responding, 0:40): the
	   name block on the left, and on the right a corner column holding the
	   small bare chevron (the card menu) with the hashtag bandages stacked
	   under it, bleeding past the right border. The column is a flex child
	   of the row, so a long name shrinks around it instead of running
	   underneath, and menu and bandages never share a slot (issue #22). */
	.status-header {
		/* The inline padding is referenced by .bandage below, which cancels it
		   to sit flush on the card's right border. Keep both sides on this
		   token so they can never drift apart. */
		--status-header-pad-x: 16px;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 6px;
		/* right: the inline pad plus room for the absolute corner chevron */
		padding: var(--status-header-pad-x) calc(var(--status-header-pad-x) + 20px) 12px
			var(--status-header-pad-x);
		position: relative;
	}
	.status-header-top {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}

	/* Chevron over the bandage stack. Its right edge cancels the header
	   padding and hangs 4px past the card border (the card is overflow:
	   visible); the chevron itself stays centred over the tabs. */
	/* The chevron belongs to the card's top-right corner, not the name
	   row: on a boosted post the name row starts under "Boosted by", and
	   the chevron must not follow it down. */
	.corner {
		position: absolute;
		top: 8px;
		right: 8px;
		z-index: 2;
	}
	/* The stack floats at the top of the post body and is pulled up by the
	   name row's height (avatar 40px + header bottom pad 12px, less a 16px
	   drop under the chevron), so the first tab sits on the name row and
	   the post text wraps beside the rest instead of waiting below an
	   empty column. Hangs 4px past the card's right border. */
	.bandage-stack {
		float: right;
		position: relative;
		z-index: 1;
		max-width: 45%;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		margin: -36px -4px 8px 12px;
	}
	/* Columns run right to left: the first continues straight down from
	   the lead tab, overflow columns open to its left. */
	.bandage-more {
		position: absolute;
		top: 100%;
		right: 0;
		display: flex;
		flex-direction: row-reverse;
		align-items: flex-start;
		gap: 4px;
		padding-top: 4px;
		opacity: 0;
		visibility: hidden;
		transform: translateY(-4px);
		/* Coyote time: the list lingers after the pointer leaves, so a
		   diagonal move toward a lower tab, or a slip off the edge, does not
		   snap it shut. Opening stays instant (see the open rule below). */
		--bandage-linger: 400ms;
		transition:
			opacity var(--motion-fast) var(--ease-out) var(--bandage-linger),
			transform var(--motion-fast) var(--ease-out) var(--bandage-linger),
			visibility 0s linear calc(var(--bandage-linger) + var(--motion-fast));
	}
	.bandage-stack:hover .bandage-more,
	.bandage-stack:focus-within .bandage-more,
	.bandage-stack.open .bandage-more {
		opacity: 1;
		visibility: visible;
		transform: none;
		transition-delay: 0s;
	}
	.bandage-column {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
	}
	/* Overlaid tabs sit on post text: give them the solid card behind the tint. */
	/* Overlaid tabs sit on post text and media, where the resting grey
	   disappears: give them an opaque fill, a hairline and a lift. */
	.bandage-more .bandage {
		background: color-mix(in srgb, var(--text) 7%, var(--card-bg));
		color: var(--text);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--text) 14%, transparent),
			0 2px 6px color-mix(in srgb, var(--text) 22%, transparent);
	}
	@media (prefers-reduced-motion: reduce) {
		/* no slide or fade, but keep the coyote-time linger */
		.bandage-more {
			transform: none;
			transition: visibility 0s linear var(--bandage-linger);
		}
	}
	/* Boxes after the stack start below it; text blocks wrap beside it. */
	.bandage-stack ~ :global(*) {
		clear: right;
	}
	.bandage-stack ~ .card-notice,
	.bandage-stack ~ .spoiler,
	.bandage-stack ~ .content {
		clear: none;
	}

	/* Avatar + name are one click target that opens the account popover. */
	.person-hit {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}
	.person-hit :global(.popover) {
		right: auto;
		left: 0;
		top: calc(100% + 6px);
		/* The popover is narrower than the trigger row, keep it tidily below. */
		max-width: calc(100vw - 32px);
	}

	.avatar-link {
		flex-shrink: 0;
		display: flex;
		line-height: 0;
	}
	.avatar-btn {
		padding: 0;
		border: none;
		background: transparent;
		border-radius: 50%;
		cursor: pointer;
	}
	.avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		flex-shrink: 0;
		display: block;
	}

	.status-meta {
		flex: 1;
		min-width: 0;
	}

	.display-name {
		font-size: var(--type-body-size);
		font-weight: 400;
		line-height: var(--type-body-leading);
		color: var(--text);
		background: none;
		border: none;
		padding: 0;
		margin: 0;
		font-family: var(--font-family);
		cursor: pointer;
		text-align: left;
		display: block;
		max-width: 100%;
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
		flex-wrap: wrap;
	}
	.visibility {
		font-size: var(--type-small-size);
	}
	.time-sep {
		font-size: var(--type-small-size);
	}
	.created-at {
		font-size: var(--type-small-size);
		flex-shrink: 0;
		white-space: nowrap;
	}
	.created-at a {
		color: inherit;
		text-decoration: none;
	}
	.created-at a:hover {
		text-decoration: underline;
	}
	.edited-marker {
		font-size: var(--type-small-size);
		font-style: italic;
	}

	/* ---- card menu (CSS added in issue #53; was unstyled) ---- */
	/* Positioning context for the non-portalled fallback; the dropdown itself
	   is portalled to <body> (see `use:anchored`) so it can clear the card. */
	.menu-wrap {
		position: relative;
	}
	.menu-btn {
		display: flex;
		align-self: center;
		align-items: center;
		justify-content: center;
		/* 2013: a bare grey chevron glyph, no button chrome */
		width: 28px;
		height: 20px;
		padding: 0;
		border: none;
		background: transparent;
		border-radius: 2px;
		cursor: pointer;
		color: var(--secondary-text);
		transition: background var(--motion-fast) var(--ease-out);
		flex-shrink: 0;
	}
	.menu-btn:hover {
		color: var(--text);
	}
	.menu-icon {
		font-size: var(--icon-nav);
	}

	.menu-dropdown {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		min-width: 168px;
		padding: 4px 0;
		background: var(--dialog-bg);
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
		z-index: 70;
	}
	.menu-item {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 14px;
		border: none;
		background: none;
		font-size: var(--type-body-size);
		font-family: var(--font-family);
		color: var(--text);
		text-align: left;
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.menu-item:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
	}
	.menu-item-icon {
		font-size: var(--icon-inline);
		color: var(--secondary-text);
	}
	.menu-item-danger {
		color: var(--error);
	}
	.menu-item-danger .menu-item-icon {
		color: var(--error);
	}
	.menu-confirm {
		padding: 8px 14px;
	}
	.menu-confirm-text {
		display: block;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		padding-bottom: 8px;
	}
	.menu-confirm-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}
	.menu-confirm-btn {
		border: none;
		background: none;
		padding: 4px 10px;
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		color: var(--secondary-text);
		cursor: pointer;
		border-radius: 2px;
	}
	.menu-confirm-btn.danger {
		background: var(--error);
		color: var(--alternate-text);
		font-weight: 600;
	}

	/* ---- bandage (hashtag; right edge of the row BELOW the ⋯ menu, with
	     the classic 2013 overhang, issue #22) ---- */
	/* The 2013 bandage, measured from Reading and responding (0:40 rest,
	   0:41.5 hover): a flat grey tab, no border, square corners, its top
	   ~28px below the card's top edge, overhanging the right border by a
	   few px. Hover fills it with the link blue and turns the text white. */
	.bandage {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		padding: 4px 12px 4px 10px;
		background: color-mix(in srgb, var(--text) 4%, var(--card-bg));
		color: var(--secondary-text);
		border: none;
		border-radius: 0;
		font-family: var(--font-family);
		font-size: var(--type-small-size);
		font-weight: 400;
		line-height: var(--type-small-leading);
		white-space: nowrap;
		cursor: pointer;
		transition:
			background var(--motion-fast) var(--ease-out),
			color var(--motion-fast) var(--ease-out);
	}
	.bandage:hover,
	.bandage:focus-visible,
	.bandage[aria-expanded='true'] {
		background: var(--secondary);
		color: var(--alternate-text);
	}
	.bandage:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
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

	/* One box definition shared by the CW toggle and the long-post toggle. */
	.spoiler-toggle,
	.content-toggle {
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: var(--type-body-size);
	}
	.spoiler-toggle:focus-visible,
	.content-toggle:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}

	/* ---- content ---- */
	.content {
		/* the clamp math and the leading are the same number: read the role */
		--content-line: var(--type-body-leading);
		--content-clamp-lines: 10;
		padding: 0 16px 12px;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		word-wrap: break-word;
		white-space: pre-wrap;
		color: var(--text);
	}
	/* Content warning: one bar per word, same metrics as the text, so the
	 * card is the same height hidden and revealed. */
	.content-body.redacted {
		user-select: none;
	}
	/* Positioning context for the reveal button, which must cover exactly the
	 * body box (including a clamped body) and add no height itself. */
	.content-body-wrap {
		position: relative;
	}
	/* The body is inert while redacted, so the click target is a real button
	 * above it: no hidden words are exposed, and it is one tab stop instead of
	 * an unfocusable div. Transparent so the redacted bars keep their look. */
	.redact-overlay {
		position: absolute;
		inset: 0;
		z-index: 1;
		padding: 0;
		border: none;
		border-radius: 2px;
		background: transparent;
		cursor: pointer;
	}
	.redact-overlay:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}
	.content-body.redacted :global(.rw) {
		color: transparent;
		background: linear-gradient(var(--secondary-text), var(--secondary-text)) center / 100% 5px no-repeat;
	}
	.content-body.redacted :global(a) {
		text-decoration: none;
	}
	.content-body.redacted :global(img) {
		visibility: hidden;
	}
	/* max-height, NOT -webkit-line-clamp: a line-clamped box already clips, so
	 * `scrollHeight === clientHeight` and the overflow test would lie. */
	.content.clamped .content-body {
		max-height: calc(var(--content-clamp-lines) * var(--content-line));
		overflow: hidden;
	}
	/* The button lives inside `.content` (so it inherits the 16px inset and the
	 * 12px bottom padding) but OUTSIDE `.content-body`, which is the only
	 * clamped box, so the toggle can never be clipped by its own cap. */
	.content-toggle {
		display: block;
		margin-top: 4px;
	}
	/* The prose measure (issue #133): on the status detail page the body is the
	 * page's running copy, so it caps at 68ch. The same block on a card in the
	 * lake is card copy, narrower than the cap already, and stays uncapped on
	 * purpose. The cap is on the text, not the card or the page. */
	.status-card.detail .content {
		max-inline-size: var(--measure-prose);
	}
	/* Markdown block rows come out of `renderMarkdown` as spans, not <ul>: the
	 * body is `white-space: pre-wrap` and a real list brings UA margins that
	 * fight the flat 2013 look. */
	.content :global(.md-li) {
		display: block;
	}
	.content :global(.md-quote) {
		display: block;
		padding-left: 8px;
		border-left: 2px solid var(--border-color);
	}
	.content :global(a) {
		color: var(--secondary);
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

	/* ---- link preview ---- */
	.video-card-slot {
		margin: 0 16px 16px;
	}
	.link-preview {
		display: flex;
		align-items: center;
		margin: 0 16px 16px;
		border: 1px solid var(--border-color);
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
		font-weight: 700;
		font-size: var(--type-section-size);
		line-height: var(--type-section-leading);
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
		display: -webkit-box;
	}

	.preview-description {
		font-size: var(--type-body-size);
		line-height: 1.4;
		margin-top: 4px;
		overflow: hidden;
		text-overflow: ellipsis;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
		display: -webkit-box;
	}

	.preview-url {
		font-size: var(--type-small-size);
		margin-top: 6px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* ---- media panel ---- */
	.media {
		position: relative;
		/* Own stacking layer: the open button (z 1) and hover caption (z 2)
		   inside must not rise above the hashtag list hanging over the media. */
		isolation: isolate;
		overflow: hidden;
		border-radius: 2px;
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

	.media-item-wrap {
		position: relative;
	}

	/* Invisible full-cell button overlaying the image: gives the slideshow a
	   real focusable activation target (the alternative, onclick on the img,
	   tripped svelte-check a11y warnings and was unreachable by keyboard).
	   The alt badge / hover caption (z-index 2) sit above it and stay clickable. */
	.media-open-btn {
		position: absolute;
		inset: 0;
		z-index: 1;
		padding: 0;
		border: none;
		background: transparent;
		border-radius: 2px;
		cursor: pointer;
	}
	.media-open-btn:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: -2px;
	}

	.media-item {
		display: block;
		width: 100%;
		max-width: 100%;
		cursor: pointer;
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
		z-index: 2;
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

	/* Re-censor: "Hide again" once sensitive media was revealed (issue #53). */
	.re-censor {
		position: absolute;
		top: 8px;
		right: 8px;
		z-index: 3;
		background: rgba(0, 0, 0, 0.55);
		border: 1px solid rgba(255, 255, 255, 0.35);
		color: #fff;
		font-size: var(--type-meta-size);
		font-weight: 400;
		padding: 3px 10px;
		border-radius: 2px;
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.re-censor:hover {
		background: rgba(0, 0, 0, 0.75);
	}

	/* "+N" overflow badge when more than 4 attachments (issue #53). */
	.media-more-badge {
		position: absolute;
		bottom: 8px;
		right: 8px;
		z-index: 3;
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		font-size: var(--type-small-size);
		font-weight: 400;
		padding: 2px 10px;
		border-radius: 2px;
		pointer-events: none;
	}

	/* Hover alt-text strip (issue #53, replaces the old click-to-flip). */
	.media-hover-caption {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 2;
		padding: 8px 10px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: #fff;
		background: linear-gradient(0deg, rgba(0, 0, 0, 0.75), rgba(0, 0, 0, 0.15));
		opacity: 0;
		transition: opacity var(--motion-fast) var(--ease-out);
		pointer-events: none;
		/* Long alt must stay inside the image box (visual-review #9): clamp the
		   caption to a bounded strip that scrolls when the alt overflows. */
		max-height: 45%;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 5;
		-webkit-box-orient: vertical;
		line-clamp: 5;
	}
	.media-item-wrap:hover .media-hover-caption {
		opacity: 1;
	}
	.media-hover-label {
		font-weight: 400;
	}

	/* ---- alt badge ---- */
	.alt-badge {
		position: absolute;
		top: 8px;
		left: 8px;
		background: rgba(0, 0, 0, 0.5);
		color: #fff;
		font-size: var(--type-small-size);
		font-weight: 400;
		padding: 2px 8px;
		border-radius: 2px;
		z-index: 2;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.alt-badge:hover {
		background: rgba(0, 0, 0, 0.7);
	}
	/* Missing description → warning-coloured "No alt" nudge (issue #53). */
	.alt-badge.no-alt {
		background: var(--warning);
		color: #1b1c1c;
	}
	.alt-badge.no-alt:hover {
		background: color-mix(in srgb, var(--warning) 80%, #000);
	}

	/* ---- action bar (2013-style: +1 / repost / comment / bookmark) ---- */
	.action-bar {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 16px;
		border-top: 1px solid var(--border-color);
		background: var(--card-bg);
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: color-mix(in srgb, var(--text) 4%, transparent);
		font-size: var(--type-button-size);
		font-weight: 600;
		font-family: var(--font-family);
		color: var(--secondary-text);
		cursor: pointer;
		transition:
			background var(--motion-fast) var(--ease-out),
			border-color var(--motion-fast) var(--ease-out);
		white-space: nowrap;
	}
	/* The two reaction chips do NOT cross-fade their fill: the state colour
	   lands in one frame, as the reference does for every selection (#131).
	   Their only transition is the 1px press, which is CSS `:active` so a
	   Space/Enter activation depresses the chip exactly like a click. */
	.plus-one,
	.repost-btn {
		transition: transform var(--motion-press) var(--ease-out);
	}
	.plus-one:active:not(:disabled),
	.repost-btn:active:not(:disabled) {
		transform: translateY(1px);
	}
	.action-btn:hover {
		background: var(--card-bg);
	}
	.action-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.action-icon {
		font-size: var(--icon-nav);
	}

	/* +1: own fave = brand red bg white text (favoured state) */
	.plus-one.faved {
		background: var(--brand-mark);
		border-color: var(--brand-mark);
		color: var(--alternate-text);
	}
	.plus-one.faved .plus-label {
		color: var(--alternate-text);
	}
	.plus-one {
		color: var(--secondary-text);
	}

	/* The count rolls in a fixed window. `ch` holds the width for the current
	   digit count only, so 9→10 widens the window once (same 140ms) and every
	   other change leaves the action bar exactly where it was. `tabular-nums`
	   is what makes `ch` the real digit width rather than a guess. */
	.plus-label {
		display: inline-flex;
		align-items: baseline;
	}
	.plus-count {
		display: inline-block;
		overflow: hidden;
		width: calc(var(--count-digits, 1) * 1ch);
		font-variant-numeric: tabular-nums;
		transition: width var(--motion-settle) linear;
	}
	/* A roll, not a crossfade: the new number enters from the side it grew
	   towards. Keyed on the count, so a second change mid-roll restarts it. */
	.plus-digit {
		display: inline-block;
	}
	.plus-count.roll-up .plus-digit {
		animation: count-roll-up var(--motion-settle) var(--ease-out);
	}
	.plus-count.roll-down .plus-digit {
		animation: count-roll-down var(--motion-settle) var(--ease-out);
	}
	@keyframes count-roll-up {
		from {
			transform: translateY(100%);
			opacity: 0;
		}
	}
	@keyframes count-roll-down {
		from {
			transform: translateY(-100%);
			opacity: 0;
		}
	}

	/* Visually hidden, still announced (the +1 count's audible equivalent). */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	/* Repost: boosted state */
	.repost-btn.boosted {
		background: color-mix(in srgb, var(--success) 12%, transparent);
		border-color: var(--success);
		color: var(--success);
	}

	/* Composer row: only rendered while composing, BELOW the one-line action
	   bar (visual-review #13); no popover chrome / resize handle. */
	.comment-inline {
		padding: 8px 16px;
		background: var(--card-bg);
	}
	/* Idle: input sits inside the flex action bar between reshare and
	   bookmark, grow into the slack so the bar stays ONE line (#53). */
	.comment-input {
		flex: 1 1 auto;
		min-width: 0;
		padding: 6px 8px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		color: var(--secondary-text);
		outline: none;
		cursor: text;
		transition: border-color var(--motion-fast) var(--ease-out);
	}
	.comment-input::placeholder {
		color: var(--secondary-text);
	}
	.comment-input:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.comment-input:focus {
		border-color: var(--secondary);
	}

	.comment-expanded {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.comment-textarea {
		display: block;
		width: 100%;
		min-height: 60px;
		border: 1px solid var(--track);
		border-radius: 2px;
		padding: 8px;
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		color: var(--text);
		resize: none; /* drop the popover resize handle (visual-review #13) */
		outline: none;
		background: var(--dialog-bg);
	}
	.comment-textarea:focus {
		border-color: var(--secondary);
	}
	.comment-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}
	.comment-post-btn {
		background: var(--success);
		color: var(--alternate-text);
		border: none;
		border-radius: 2px;
		padding: 4px 12px;
		font-size: var(--type-button-size);
		font-weight: 600;
		font-family: var(--font-family);
		cursor: pointer;
	}
	.comment-post-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--success) 85%, #000);
	}
	.comment-post-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.comment-cancel-btn {
		background: none;
		border: none;
		color: var(--secondary-text);
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		cursor: pointer;
		padding: 4px 8px;
	}
	.comment-cancel-btn:hover {
		color: var(--text);
	}

	/* Bookmark far right */
	.bookmark-btn.bookmarked {
		background: color-mix(in srgb, var(--secondary) 12%, transparent);
		border-color: var(--secondary);
		color: var(--secondary);
	}

	/* ---- comments summary (PostAnatomy §6) ---- */
	.comments-summary {
		background: color-mix(in srgb, var(--text) 4%, var(--card-bg));
		border-top: 1px solid var(--border-color);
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
		font-size: var(--type-small-size);
		font-family: var(--font-family);
		color: var(--secondary-text);
		cursor: pointer;
		padding: 0;
	}
	.comments-toggle:hover {
		color: var(--secondary);
	}
	.comments-count {
		font-weight: 400;
	}
	.comments-expand-icon {
		font-size: var(--icon-nav);
		transition: transform var(--motion-fast) var(--ease-out);
	}
	.facepile {
		display: flex;
		align-items: center;
	}
	.facepile-avatar {
		display: flex;
		margin-left: -6px;
		border: 2px solid var(--card-bg);
		border-radius: 50%;
	}
	.facepile-avatar:first-child {
		margin-left: 0;
	}
	.facepile-avatar img {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: block;
	}
	.facepile-avatar:hover {
		z-index: 1;
	}
	.comments-preview {
		padding: 0 16px 12px;
	}
	.comments-hint {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		margin: 0;
	}
	.comment-row {
		display: flex;
		gap: 8px;
		padding: 6px 0;
	}
	.comment-avatar-link {
		flex-shrink: 0;
		display: flex;
		line-height: 0;
	}
	.comment-avatar {
		width: 28px;
		height: 28px;
		border-radius: 50%;
	}
	.comment-body {
		flex: 1;
		min-width: 0;
	}
	.comment-meta {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}
	.comment-author {
		font-size: var(--type-small-size);
		font-weight: 400;
		color: var(--text);
	}
	.comment-time {
		font-size: var(--type-meta-size);
	}
	.comment-text {
		margin: 2px 0 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
		word-wrap: break-word;
	}
	.comment-text :global(a) {
		color: var(--secondary);
	}
	.view-all-link {
		display: inline-block;
		margin-top: 6px;
		font-size: var(--type-button-size);
		color: var(--secondary);
		text-decoration: none;
	}
	.view-all-link:hover {
		text-decoration: underline;
	}

	/* ---- account popover (person-hit) ---- */
	.person-card {
		display: flex;
		flex-direction: column;
	}
	.person-header {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 2px 2px 10px;
	}
	.person-avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.person-identity {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.person-name {
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.person-handle {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.person-actions {
		display: flex;
		flex-direction: column;
		border-top: 1px solid var(--border-color);
		padding-top: 4px;
	}
	.person-action {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 4px;
		border: none;
		background: none;
		font-size: var(--type-button-size);
		font-family: var(--font-family);
		color: var(--text);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		border-radius: 2px;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.person-action:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
		text-decoration: none;
	}
	.person-action-icon {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}

	/* ---- flip back faces: hashtag carousel ---- */
	.hashtag-back-header {
		padding: 12px 16px;
		text-align: center;
		position: relative;
		border-bottom: 1px solid var(--border-color);
	}
	.hashtag-back-close {
		position: absolute;
		top: 8px;
		right: 8px;
		width: 28px;
		height: 28px;
		border: none;
		background: var(--secondary-text);
		border-radius: 50%;
		cursor: pointer;
		color: var(--dialog-bg);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.hashtag-back-close:hover {
		background: color-mix(in srgb, var(--secondary-text) 75%, #000);
	}

	.hashtag-back-title {
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--secondary);
		text-decoration: none;
	}
	.hashtag-back-title:hover {
		text-decoration: underline;
	}

	.hashtag-back-related {
		font-size: var(--type-meta-size);
		color: var(--secondary-text);
		margin-top: 4px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 4px;
	}
	.hashtag-back-related .related-label {
		margin-right: 2px;
	}
	.hashtag-back-related a {
		color: var(--secondary);
		text-decoration: none;
	}
	.hashtag-back-related a:hover {
		text-decoration: underline;
	}

	.hashtag-back-carousel {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 14px 8px;
	}
	.hashtag-back-hint {
		flex: 1 1 auto;
		min-width: 0;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		text-align: center;
		margin: 0;
		padding: 8px 0;
	}

	.carousel-arrow {
		flex: 0 0 auto;
		width: 28px;
		height: 28px;
		border: none;
		border-radius: 50%;
		background: transparent;
		color: var(--secondary-text);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.carousel-arrow:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.carousel-arrow.prev {
		order: 0;
	}
	.carousel-arrow.next {
		order: 2;
	}

	.carousel-post {
		order: 1;
		flex: 1 1 auto;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.carousel-post-header {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.carousel-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		flex-shrink: 0;
		display: block;
	}
	.carousel-post-meta {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.carousel-author {
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.carousel-time {
		font-size: var(--type-meta-size);
	}
	.carousel-open {
		display: flex;
		color: var(--secondary-text);
		text-decoration: none;
	}
	.carousel-open:hover {
		color: var(--secondary);
	}
	.carousel-content {
		margin: 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
		word-wrap: break-word;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		-webkit-box-orient: vertical;
		line-clamp: 4;
	}
	.carousel-content :global(a) {
		color: var(--secondary);
	}
	.carousel-image {
		width: 100%;
		height: auto;
		display: block;
		border-radius: 2px;
	}

	.carousel-dots {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 8px;
		padding: 10px 0 14px;
	}
	.carousel-dot {
		width: 11px;
		height: 11px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: var(--track);
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.carousel-dot.active {
		background: var(--secondary);
	}
	.carousel-dot-ellipsis {
		color: var(--secondary-text);
		font-size: var(--type-meta-size);
		line-height: 1;
		padding-bottom: 2px;
		pointer-events: none;
		user-select: none;
	}
</style>