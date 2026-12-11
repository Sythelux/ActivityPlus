<script lang="ts">
	import { page } from '$app/state';
	import { isComingSoon } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { goto } from '$app/navigation';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { isHomePath, matchesPath, waffleAreaFor, areaFor } from '$lib/navigation';
	import { areaInkStyle } from '$lib/areas';
	import WaffleMenu from '$lib/components/WaffleMenu.svelte';
	import NotificationPanel from '$lib/components/NotificationPanel.svelte';
	import AccountMenu from '$lib/components/AccountMenu.svelte';
	import SearchBox from '$lib/components/SearchBox.svelte';

	/**
	 * Topbar: 64px global nav bar.
	 * Tokens: bg #fbf9f9, border #c2c6d5, height 64px.
	 * Every destination carries its label, and the active one also carries its
	 * icon. Below the measured widths in the compression block at the bottom of
	 * this file the labels give way to icon-only links; a destination is never
	 * dropped.
	 *
	 * Five destinations are permanent (Home, Profile, Explore, Events, Groups).
	 * A Waffle-only area (Settings, Notifications, Gatherings, Places, Admin)
	 * joins them for as long as you are inside it, as an ordinary active link
	 * from `waffleAreaFor`; it is never given a permanent slot.
	 * Owns brand, nav, search, share, avatar. Waffle and notifications
	 * are self-contained child components (WaffleMenu, NotificationPanel).
	 */
	const path = $derived(page.url.pathname);
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const currentUser = $derived($auth.currentUserAccount);

	// Home owns the whole home timeline tab set (`/`, `/local`, `/public` and
	// the lists), so Local, Public and a list page keep the Home underline and
	// icon while the Menubar still shows the home tabs. The
	// predicate is shared with the root layout so the two cannot diverge.
	function isActive(href: string): boolean {
		if (href === '/') return isHomePath(path);
		return matchesPath(path, href);
	}

	// The user's own profile, matching the AccountMenu link.
	const profileHref = $derived(currentUser ? `/accounts/${encodeURIComponent(currentUser.acct)}` : '');

	// Waffle-only areas (Settings, Notifications, Gatherings, Places, Admin) are
	// reached from the Waffle and have no permanent Topbar link: the bar carries
	// more destinations than fit at once. While you are inside one it appears as
	// an ordinary active link, so the bar always answers "where am I" without
	// claiming a slot for a section you are not in. The descriptor (and its
	// icon, matching the Waffle tile) lives in `$lib/navigation`; nothing here
	// duplicates it.
	const waffleArea = $derived(waffleAreaFor(path));
	const waffleAreaLabel = $derived(waffleArea ? $t(waffleArea.labelTag) : '');

	// The area this URL is in. One answer for the whole shell: the
	// active destination here and the active Menubar tab below read the same
	// token, so the area reads the same in the bar and in the menu. `null` for a
	// route that belongs to no area, which keeps the global `--primary` mark.
	const area = $derived(areaFor(path));
</script>

<header class="topbar">
	<div class="topbar-inner">
		<!-- Left: brand + nav -->
		<div class="topbar-left">
			<a class="brand" href="/">
				<span class="brand-text">Activity</span><span class="brand-plus">+</span>
			</a>

			<nav class="topbar-nav" class:with-area={Boolean(waffleArea)} style={areaInkStyle(area)}>
				<a class="nav-link" class:active={isActive('/')} href="/" aria-label="Home">
					<span class="material-symbols-outlined nav-icon" aria-hidden="true">home</span>
					<span class="nav-label">Home</span>
				</a>

				{#if currentUser}
					<a
						class="nav-link"
						class:active={isActive(profileHref)}
						href={profileHref}
						aria-label="Profile"
					>
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">person</span>
						<span class="nav-label">Profile</span>
					</a>
				{:else}
					<span
						class="nav-link disabled"
						title={$t(I18nTags.nav.profile_sign_in)}
						aria-label="Profile"
						aria-disabled="true"
					>
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">person</span>
						<span class="nav-label">Profile</span>
					</span>
				{/if}

				<a class="nav-link" class:active={isActive('/explore')} href="/explore" aria-label="Explore">
					<span class="material-symbols-outlined nav-icon" aria-hidden="true">explore</span>
					<span class="nav-label">Explore</span>
				</a>

				<!-- Events: always shown now (events are detected from the
				     status itself, not gated on the home server being Mobilizon). -->
				{#if isComingSoon('/events')}
					<span class="nav-link disabled" title={$t(I18nTags.nav.coming_soon)} aria-label="Events" aria-disabled="true">
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">calendar_month</span>
						<span class="nav-label">Events</span>
					</span>
				{:else}
					<a class="nav-link" class:active={isActive('/events')} href="/events" aria-label="Events">
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">calendar_month</span>
						<span class="nav-label">Events</span>
					</a>
				{/if}

				{#if isComingSoon('/groups')}
					<span class="nav-link disabled" title={$t(I18nTags.nav.coming_soon)} aria-label="Groups" aria-disabled="true">
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">group</span>
						<span class="nav-label">Groups</span>
					</span>
				{:else}
					<a class="nav-link" class:active={isActive('/groups')} href="/groups" aria-label="Groups">
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">group</span>
						<span class="nav-label">Groups</span>
					</a>
				{/if}

				<!-- Waffle-only area: present only while you are inside it, and
				     always the active link. -->
				{#if waffleArea}
					<a class="nav-link active" href={waffleArea.base} aria-label={waffleAreaLabel}>
						<span class="material-symbols-outlined nav-icon" aria-hidden="true">{waffleArea.icon}</span>
						<span class="nav-label">{waffleAreaLabel}</span>
					</a>
				{/if}
			</nav>
		</div>

		<!-- Center: search (the global "Search the Fediverse" box) -->
		<div class="topbar-search">
			<SearchBox />
		</div>

		<!-- Right: waffle, bell, share, avatar -->
		<div class="topbar-actions">
			<!-- Waffle -->
			<WaffleMenu />

			<!-- Bell with badge -->
			{#if isAuthenticated}
				<NotificationPanel />
			{/if}

		<!-- Share button -->
		<button class="share-btn" type="button" aria-label="Share" onclick={() => composerTrigger.set('topbar-share')}>
			<span class="share-plus">+</span>
			<span>Share</span>
		</button>

			<!-- Avatar + account menu (profile / settings / log out) -->
			{#if isAuthenticated && currentUser}
				<AccountMenu />
			{/if}
		</div>
	</div>
</header>

<style>
	/* Topbar: 64px, chrome surface. Global
	   destinations stay viewport-anchored: this bar is
	   deliberately NOT aligned with the centred lake it frames. */
	.topbar {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: 64px;
		z-index: 50;
		background: var(--topbar-bg);
		border-bottom: 1px solid var(--track);
	}

	.topbar-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 100%;
		padding: 0 16px;
		box-sizing: border-box;
		gap: 16px;
	}

	.topbar-left {
		display: flex;
		align-items: center;
		gap: 24px;
		flex: 0 0 auto;
	}

	.brand {
		display: flex;
		align-items: center;
		text-decoration: none;
		flex-shrink: 0;
	}
	.brand:hover {
		text-decoration: none;
	}
	.brand-text {
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}
	/* Raised "+", the same A⁺ idea as the app icon */
	.brand-plus {
		position: relative;
		top: -0.5em;
		margin-left: 1px;
		font-size: var(--icon-inline);
		font-weight: 400;
		line-height: 1;
		color: var(--brand-mark, #db4437);
	}

	/* Nav links: label always, icon only on the active destination */
	.topbar-nav {
		display: flex;
		align-items: center;
		gap: 4px;
		flex: 0 0 auto;
	}

	.nav-link {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 8px 10px;
		flex: 0 0 auto;
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: var(--type-button-leading);
		color: var(--secondary-text);
		text-decoration: none;
		border-radius: 2px;
		transition:
			background var(--motion-fast) var(--ease-out),
			color var(--motion-fast) var(--ease-out);
		white-space: nowrap;
	}
	.nav-link:hover {
		background: var(--surface-hover);
		text-decoration: none;
	}
	/* The current destination keeps the bar's own background on hover. The ink and the 3px rule already say "you are here", and clicking
	   only reloads the page, so the fill is not an affordance here, it is a
	   background the Dark What's Hot and Profile inks cannot carry (they sit at
	   4.35:1 and 4.39:1 on `--surface-hover`). Inactive links keep theirs. */
	.nav-link.active:hover {
		background: transparent;
	}
	/* 3px active underline on both bars, in the colour
	   of the area you are in: `--area-current-ink` is declared once
	   on the nav above from the shared map, and falls back to `--primary` on a
	   route that belongs to no area. */
	.nav-link.active {
		color: var(--area-current-ink, var(--primary));
		border-bottom: 3px solid var(--area-current-ink, var(--primary));
		padding-bottom: 5px;
		margin-bottom: -3px;
	}
	/* Grey not hide: hoverable so the title tooltip is reachable, but the
	   hover highlight is suppressed to keep it reading as non-actionable. */
	.nav-link.disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.nav-link.disabled:hover {
		background: transparent;
	}
	/* Decorative glyph: hidden from AT, the link's name comes from its
	   aria-label so the icon-only form keeps announcing the destination. */
	.nav-icon {
		display: none;
		font-size: var(--icon-nav);
		font-variation-settings: 'FILL' 1;
	}
	.nav-link.active .nav-icon {
		display: inline-block;
	}

	/* Search: the one flex child that gives up width first. 160px is the
	   floor before it collapses to the icon button: 120px of input plus the
	   40px button, so it never shrinks to zero while the button overflows. */
	.topbar-search {
		flex: 1 1 auto;
		display: flex;
		justify-content: center;
		max-width: 600px;
		min-width: 160px;
		padding: 0 16px;
	}
	/* Right actions */
	.topbar-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	.share-btn {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 6px 12px;
		background: var(--topbar-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		font-size: var(--type-button-size);
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
		color: var(--text);
		transition:
			background var(--motion-fast) var(--ease-out),
			box-shadow var(--motion-fast) var(--ease-out);
		white-space: nowrap;
	}
	.share-btn:hover {
		background: var(--surface-hover);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}
	.share-plus {
		font-size: var(--icon-nav);
		line-height: 1;
	}

	/*
	 * Narrow widths: a measured compression ladder, not guessed breakpoints
	 *. Each note gives the measured width at which that
	 * state still fits on the one 64px line, in Chromium at 1× with Roboto Flex
	 * and Material Symbols loaded; the query sits just above it. Order: the
	 * search field gives up its width, then its text, then the nav labels, then
	 * the wordmark. No destination is ever hidden, and no child shrinks to zero
	 * while its contents overflow.
	 */
	@media (max-width: 1100px) {
		.topbar-inner {
			gap: 8px;
		}
		.topbar-search {
			padding: 0 8px;
		}
		.nav-link {
			padding: 8px 6px;
		}
	}
	/* Labels + 160px search + share label need 832px. */
	@media (max-width: 840px) {
		.share-btn > span:not(.share-plus) {
			display: none;
		}
	}
	/* Labels + a usable search field no longer fit, so from here the
	   DESTINATIONS pay, not the field: every link keeps its icon and its
	   aria-label, and the search field keeps the rest of the line. The field is
	   worth that because it is the fast path, not because there is nowhere else
	   to type, below 481px it does give way, to a link to `/search`. */
	@media (max-width: 800px) {
		.nav-icon {
			display: inline-block;
		}
		.nav-label {
			display: none;
		}
		.topbar-search {
			flex: 1 1 0;
			min-width: 0;
			padding: 0 8px;
		}
	}
	/*
	 * A Waffle-only area adds a sixth destination to the bar. Its
	 * label is what pays for it: six labels beside the full search field need
	 * 912px, so from 920px down those labels give way to their icons while the
	 * five permanent destinations keep theirs until the shared 800px step. The
	 * search field is global chrome and keeps its own ladder untouched.
	 */
	@media (max-width: 920px) {
		.topbar-nav.with-area .nav-icon {
			display: inline-block;
		}
		.topbar-nav.with-area .nav-label {
			display: none;
		}
	}
	/* The icon row is also the point where the bar tightens its own paddings,
	   so the search field gives up as little as possible at the narrow end. */
	@media (max-width: 680px) {
		.topbar-inner {
			padding: 0 12px;
		}
		.nav-link {
			padding: 8px 5px;
		}
		.topbar-actions {
			gap: 4px;
		}
		.share-btn {
			padding: 6px 8px;
		}
	}
	/* The wordmark is what goes next: it only repeats the Home destination,
	   which keeps its own icon, so every route stays reachable at every width.
	   Measured against a real search field rather than the old stub, which
	   never needed one: icon links + wordmark + a field would need ~700px, so
	   from 660px down the wordmark pays instead of the field. */
	@media (max-width: 660px) {
		.brand {
			display: none;
		}
		.topbar-left {
			gap: 0;
		}
	}
	/* Last rung: below this the line cannot hold five destinations,
	   four actions and any field at all, so the slot drops to its 40px
	   magnifier, a **link to `/search`**, whose first row is the field, never a
	   button that opens a surface with no field in it. It is the same
	   40px the button already took, so the bar does not move. See the ladder
	   note at the top of the file. */
	@media (max-width: 480px) {
		.topbar-search {
			flex: 0 0 auto;
			min-width: 0;
			padding: 0;
		}
	}
	/*
	 * Narrow phones: a Waffle-only area is a sixth icon in the row, which the
	 * five-destination ladder was measured without. On those routes only, the
	 * area nav drops its gaps and tightens link padding (34px), so the bar
	 * bottoms out at 354px instead of ~382px (the permanent five bottom out at
	 * 346px; both are under the 360px practice floor). Nothing else changes.
	 */
	@media (max-width: 560px) {
		.topbar-nav.with-area {
			gap: 0;
		}
		.topbar-nav.with-area .nav-link {
			padding-left: 3px;
			padding-right: 3px;
		}
	}
	/* Last stop (phones): 28px links and 36px action circles need 354px for
	   the 8px gutter (flush at 346px). Nothing is hidden here either. */
	@media (max-width: 410px) {
		.topbar-inner {
			padding: 0 8px;
			gap: 4px;
		}
		.topbar-nav {
			gap: 2px;
		}
		.nav-link {
			padding: 8px 4px;
		}
		.topbar-actions {
			gap: 2px;
		}
		.topbar-actions :global(.popup-btn) {
			width: 36px;
			height: 36px;
		}
	}
</style>
