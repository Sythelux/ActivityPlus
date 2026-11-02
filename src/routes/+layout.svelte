<script lang="ts">
	import '$lib/styles/theme.css';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { announceSharedPost } from '$lib/stores/sharedPost';
	import { loadAdminConfig } from '$lib/stores/adminConfig';
	import { lists, loadLists } from '$lib/stores/lists';
	import { groups, loadGroups } from '$lib/stores/groups';
	import { scheduleIdleConnectionsWarmup } from '$lib/stores/connections';
	import { applyTheme, ThemeNames } from '$lib/themes';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { isHomePath, matchesPath } from '$lib/navigation';
	import Topbar from '$lib/components/Topbar.svelte';
	import Menubar from '$lib/components/Menubar.svelte';
	import { getDetectedSNS } from '$lib/api';
	import { discoveryTabSupport } from '$lib/api/discovery';
	import ComposerCard from '$lib/components/ComposerCard.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import { groupServersOf, homeServerHost, planGroupServerTabs } from '$lib/api/groups';
	import { SETTINGS_CATEGORIES, settingsCategoryHref } from '$lib/search/settingsSearch';
	import {
		NOTIFICATION_FILTERS,
		notificationFilterHref
	} from '$lib/notificationFilters';

	let { children } = $props();

	const isLoginRoute = $derived(page.url.pathname === '/login');
	const showShell = $derived(!isLoginRoute);
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	// Pages without a timeline have no stream for a new post to appear in, so
	// the layout's fallback composer confirms a share with a short toast. It
	// also announces the post (`sharedPost`) so a page that shows its own feed
	// (the profile's Posts tab) can refresh instead of going stale.
	let sharedToast = $state<{ id: string } | null>(null);
	let sharedTimer: ReturnType<typeof setTimeout> | undefined;
	function flashShared(status: Entity.Status): void {
		announceSharedPost(status);
		sharedToast = { id: status.id };
		clearTimeout(sharedTimer);
		sharedTimer = setTimeout(() => (sharedToast = null), 5000);
	}
	const path = $derived(page.url.pathname);

	let isAdminProbe = $state(false);
	$effect(() => {
		if (!isAuthenticated) { isAdminProbe = false; return; }
		let cancelled = false;
		import('$lib/api/admin').then(({ isAdmin }) => {
			isAdmin().then((v) => { if (!cancelled) isAdminProbe = v; }).catch(() => {});
		});
		return () => { cancelled = true; };
	});

	$effect(() => {
		const themeName = $settings.themeName;
		applyTheme(themeName);
		// System follows the OS preference, also when it changes while open.
		if (themeName !== ThemeNames.SYSTEM || typeof window === 'undefined') return;
		const query = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = (): void => applyTheme(themeName);
		query.addEventListener('change', onChange);
		return () => query.removeEventListener('change', onChange);
	});

	// Deployment-level config (admin-set groups / Jitsi / Keyoxide providers).
	// Fetched once; the store stays empty if the endpoint is unavailable.
	$effect(() => {
		void loadAdminConfig();
	});

	// The Accessibility setting mirrors the OS-level `prefers-reduced-motion`
	// by toggling a class on <html>; theme.css disables animations under it.
	$effect(() => {
		if (typeof document === 'undefined') return;
		document.documentElement.classList.toggle('reduce-motion', $settings.reduceMotion);
	});

	// Load the signed-in user's lists once so the home menubar can show real
	// list tabs; `/lists` shares the same fetch via the store.
	$effect(() => {
		if (!isAuthenticated) return;
		loadLists().catch(() => {});
	});

	// Load the signed-in user's subscribed groups once so the `/groups`
	// menubar can show real group tabs. Needs the current user's id (the
	// follow list is theirs), so re-run when the account arrives.
	const currentUserId = $derived($auth.currentUserAccount?.id ?? '');
	$effect(() => {
		if (!isAuthenticated || !currentUserId) return;
		loadGroups().catch(() => {});
	});

	// Warm the shared "my following/followers" cache during idle time so
	// features that need it (the list editor, Explore's suggestions) usually
	// find it already there instead of each firing their own request.
	$effect(() => {
		if (!isAuthenticated || !currentUserId) return;
		scheduleIdleConnectionsWarmup();
	});

	// Menubar tabs are filters, not nav. List tabs are the user's real lists
	// (capped, then "More" → /lists), no fabricated entries.
	type TabItem = { label: string; href: string; icon?: string; disabled?: boolean; title?: string };

	/** How many list tabs fit before they collapse into the "More" tab. */
	const LIST_TAB_CAP = 3;

	/**
	 * How many per-server group tabs fit before they collapse into "More".
	 * Domain, not group: one Pleroma instance hosts many groups (issue #61).
	 */
	const GROUP_TAB_CAP = 3;

	/**
	 * Where the groups "More" overflow goes. MUST be unique across every tab in
	 * `groupsTabs`: `Menubar.svelte` keys its `{#each}` on `tab.href`, so a
	 * duplicate takes the whole shell down.
	 */
	const GROUPS_MORE_HREF = '/groups/servers';

	/** A `/groups/server/<domain>` page, used to hand the active tab to `More`. */
	const GROUPS_SERVER_PATH = /^\/groups\/server\/[^/]+\/?$/;

	const listTabs = $derived<TabItem[]>(
		isAuthenticated
			? $lists.slice(0, LIST_TAB_CAP).map((list) => ({
					label: list.title,
					href: `/lists/${encodeURIComponent(list.id)}`,
					title: $t(I18nTags.lists.menubar_list_title, { title: list.title })
				}))
			: []
	);

	const moreTab = $derived<TabItem[]>(
		isAuthenticated
			? [
					{
						label: $t(I18nTags.lists.menubar_more),
						href: '/lists',
						title: $t(I18nTags.lists.menubar_more_title)
					}
				]
			: []
	);

	const homeTabs = $derived<TabItem[]>([
		{ label: 'Following', href: '/', title: 'Home feed (GET /api/v1/timelines/home)' },
		{ label: 'Local', href: '/local', title: 'Local timeline (GET /api/v1/timelines/public?local=true)' },
		{ label: 'Public', href: '/public', title: 'Public/federated (GET /api/v1/timelines/public)' },
		...listTabs,
		...moreTab
	]);

	// Explore tabs (issue #49): Discover · Hot · Tags · People · Links.
	// Grey-not-hide: unsupported subtabs stay visible but disabled
	// (Menubar renders `disabled` as opacity-40). hot/links are always
	// enabled, probe fails soft into client-side synthesis.
	const exploreSupport = $derived.by(() => {
		// Touch the store so the derived re-runs once auth hydrates on the
		// client (getDetectedSNS() itself reads localStorage non-reactively).
		void $auth.mastodonServerUri;
		return discoveryTabSupport(getDetectedSNS());
	});
	const exploreTabs = $derived([
		{ label: 'Discover', href: '/explore', title: 'Explore/discover (GET /api/v1/trends)' },
		{ label: 'Hot', href: '/explore/hot', title: "What's Hot, ranked client-side", disabled: !exploreSupport.hot },
		{ label: 'Tags', href: '/explore/tags', title: 'Trending tags', disabled: !exploreSupport.tags },
		{ label: 'People', href: '/explore/suggestions', title: 'Suggested people', disabled: !exploreSupport.people },
		{ label: 'Links', href: '/explore/links', title: 'Trending links', disabled: !exploreSupport.links },
	]);

	// On `/groups*` the menubar is: My groups · Suggested · one tab per server
	// the user has groups on (following a Group actor = membership), capped, then
	// "More" → the full server index. `More` MUST NOT point at `/groups`: "My
	// groups" already owns that href, and `Menubar.svelte` keys its `{#each}` on
	// `tab.href`, so a duplicate is a hard `each_key_duplicate` crash.
	// `/groups/servers` is the only href in the tree that stays unique as the
	// tab set grows.
	//
	// The home server's host files *local* accounts under a domain, a local
	// `acct` carries no `@domain` of its own.
	const groupHomeHost = $derived(homeServerHost($auth.mastodonServerUri));

	const groupServerBuckets = $derived(
		isAuthenticated ? groupServersOf($groups, groupHomeHost) : []
	);
	const groupServerPlan = $derived(planGroupServerTabs(groupServerBuckets, GROUP_TAB_CAP));

	const groupsServerTabs = $derived<TabItem[]>(
		groupServerPlan.shown.map((domain) => ({
			label: domain,
			href: `/groups/server/${encodeURIComponent(domain)}`,
			title: $t(I18nTags.groups.menubar_server_title, { domain })
		}))
	);

	const groupsMoreTab = $derived<TabItem[]>(
		groupServerPlan.overflowed
			? [{ label: $t(I18nTags.groups.menubar_more), href: GROUPS_MORE_HREF }]
			: []
	);

	const groupsTabs = $derived<TabItem[]>([
		{
			label: $t(I18nTags.groups.menubar_mine),
			href: '/groups',
			title: $t(I18nTags.groups.menubar_mine_title)
		},
		{
			label: $t(I18nTags.groups.menubar_suggested),
			href: '/groups/suggested',
			title: $t(I18nTags.groups.menubar_suggested_title)
		},
		...groupsServerTabs,
		...groupsMoreTab
	]);

	const isHome = $derived(isHomePath(path));
	const isExplore = $derived(path.startsWith('/explore'));
	const isGroups = $derived(path.startsWith('/groups'));

	// Issue #67: Discover · Your circles · Your reviews. Marketplace (the
	// Flohmarkt shelf) is a later phase, not shipped yet, same reasoning as
	// Events' deferred "Groups' events" tab initially.
	const isPlaces = $derived(path.startsWith('/places'));
	const placesTabs = $derived<TabItem[]>([
		{ label: $t(I18nTags.places.tab_discover), href: '/places' },
		{ label: $t(I18nTags.places.tab_following), href: '/places/following' },
		{ label: $t(I18nTags.places.tab_your_reviews), href: '/places/your-reviews' }
	]);

	// Issue #63: Upcoming · Your events · Groups' events · Past.
	const isEvents = $derived(path.startsWith('/events'));
	const eventsTabs = $derived<TabItem[]>([
		{ label: $t(I18nTags.events.tab_upcoming), href: '/events' },
		{ label: $t(I18nTags.events.tab_your_events), href: '/events/your-events' },
		{ label: $t(I18nTags.events.tab_groups_events), href: '/events/groups' },
		{ label: $t(I18nTags.events.tab_past), href: '/events/past' }
	]);

	// Settings is a Waffle-only area, so its Menubar carries the categories
	// themselves: the bar is the section's navigation, not a filter over one
	// list. The tabs come from `SETTINGS_CATEGORIES` (the same source the
	// in-page menu renders), so order, labels and hrefs cannot drift apart. The
	// in-page category card stays on purpose: it is the category index and the
	// search surface, a deliberate exception to "the Menubar owns the sub-nav"
	// (issue #105).
	//
	// `/settings` is the category index (and, on desktop, a forward to the first
	// category), so no tab is active there; `/settings/muted` is the muted-list
	// manager, not a category, so it lights nothing rather than falsely
	// selecting the nearest prefix.
	const isSettings = $derived(path.startsWith('/settings'));
	const settingsTabs = $derived<TabItem[]>(
		SETTINGS_CATEGORIES.map((category) => ({
			label: $t(category.titleTag),
			href: settingsCategoryHref(category.id),
			title: $t(category.subTag)
		}))
	);

	// Notifications is a Waffle-only area whose Menubar is the four classic
	// verbs. The tabs are query params on the one page (see
	// `$lib/notificationFilters`), so `activeHref` has to keep the query: the
	// selected tab is the exact href, never the path prefix. Without that, every
	// `/notifications*` URL would light `All`.
	const isNotifications = $derived(matchesPath(path, '/notifications'));
	const notificationsTabs = $derived<TabItem[]>(
		NOTIFICATION_FILTERS.map((filter) => ({
			label: $t(filter.labelTag),
			href: notificationFilterHref(filter.id)
		}))
	);

	// Gatherings and Admin have one page each and no sub-nav of their own. They
	// keep a single area tab: the 48px bar stays, names the area, and the
	// content offset below it never changes. They must not fall through to the
	// home tabs, which is what used to happen on every route without a branch.
	const isGatherings = $derived(matchesPath(path, '/gatherings'));
	const gatheringsTabs = $derived<TabItem[]>([
		{ label: $t(I18nTags.gatherings.title), href: '/gatherings', icon: 'videocam' }
	]);
	const isAdmin = $derived(matchesPath(path, '/admin'));
	const adminTabs = $derived<TabItem[]>([
		{ label: $t(I18nTags.nav.admin), href: '/admin', icon: 'admin_panel_settings' }
	]);

	// On a profile the sub bar shows the profile's own tabs, not stream filters
	// (docs/research/reference-2013-2013-profile.md §1). About comes first and is
	// the profile base itself: `/accounts/<acct>` renders the About pane, and
	// `/accounts/<acct>/about` is its alias (issue #70). Posts lives at `/posts`.
	const isProfile = $derived(path.startsWith('/accounts/'));
	const profileBase = $derived.by(() => {
		const segment = path.slice('/accounts/'.length).split('/')[0];
		return `/accounts/${segment}`;
	});
	const profileTabs = $derived<TabItem[]>([
		{ label: $t(I18nTags.profile.about), href: profileBase, title: 'About this profile' },
		{
			label: $t(I18nTags.profile.posts),
			href: `${profileBase}/posts`,
			title: 'Profile posts (GET /api/v1/accounts/:id/statuses)'
		},
		{
			label: $t(I18nTags.profile.photos),
			href: `${profileBase}/photos`,
			title: 'Photos (GET /api/v1/accounts/:id/statuses?only_media=true)'
		},
		{
			label: $t(I18nTags.profile.videos),
			href: `${profileBase}/videos`,
			title: 'Videos (media statuses filtered to video)'
		}
	]);

	const menubarTabs = $derived(
		isSettings
			? settingsTabs
			: isProfile
				? profileTabs
				: isExplore
					? exploreTabs
					: isGroups
						? groupsTabs
						: isEvents
							? eventsTabs
							: isPlaces
								? placesTabs
								: isNotifications
									? notificationsTabs
									: isGatherings
										? gatheringsTabs
										: isAdmin
											? adminTabs
											: homeTabs
	);

	/**
	 * Longest tab href the current path matches (exact or as a subpath).
	 *
	 * A tab whose href carries a query (`/notifications?filter=mentions`) is
	 * identified by that query, so it can only ever be an exact hit of the whole
	 * URL. Its path-only sibling (`/notifications`, the default tab) keeps
	 * prefix-matching and would otherwise stay lit on every filtered URL.
	 */
	function activeHrefFor(tabs: TabItem[], pathname: string, search: string): string {
		let best = '';
		for (const tab of tabs) {
			if (tab.href.includes('?')) {
				if (tab.href === `${pathname}${search}`) return tab.href;
				continue;
			}
			if (tab.href === '/') {
				if (pathname === '/') return '/';
				continue;
			}
			if (pathname === tab.href || pathname.startsWith(tab.href + '/')) {
				if (tab.href.length > best.length) best = tab.href;
			}
		}
		return best;
	}

	const menubarActive = $derived.by(() => {
		const match = activeHrefFor(menubarTabs, path, page.url.search);
		// The About tab's href is the profile base, so it prefix-matches every
		// profile sub-page. Only the base itself and its `/about` alias are
		// About; other sub-pages (followers, following) would otherwise light
		// it up while the tab bar is really showing a page with no tab.
		if (isProfile && match === profileBase) {
			return path === profileBase || path === `${profileBase}/about` ? match : '';
		}
		// A server page whose domain fell past the cap has no tab of its own,
		// `/groups` still prefix-matches it, so without this the bar would sit
		// on "My groups" while you are on a group server. Hand it to `More`.
		if (match === '/groups' && GROUPS_SERVER_PATH.test(path) && groupsMoreTab.length > 0) {
			return GROUPS_MORE_HREF;
		}
		return match;
	});
</script>

<svelte:head>
	<link rel="stylesheet" href="/fonts/open-sans.css" />
	<link rel="stylesheet" href="/fonts/material-icons.css" />
	<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
	<link href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@8..144,400;8..144,500;8..144,600;8..144,700&display=swap" rel="stylesheet" />
</svelte:head>

{#if showShell}
	<Topbar />
	<Menubar tabs={menubarTabs} activeHref={menubarActive} />
{/if}

<main class="content" class:with-shell={showShell}>
	{#if showShell && isAuthenticated}
		<!-- Topbar Share on pages without a timeline (places, events, profiles…). -->
		<div class="page-composer">
			<ComposerCard collapsedEl={null} fallback onPosted={flashShared} />
		</div>
	{/if}
	{@render children()}
</main>

{#if sharedToast}
	<Notice tone="warning" placement="floating">
		{$t(I18nTags.statusCard.shared_toast)}
		{#snippet action()}
			<a class="toast-link" href={`/statuses/${sharedToast!.id}`}>{$t(I18nTags.statusCard.view_post)}</a>
		{/snippet}
	</Notice>
{/if}

<style>
	.toast-link {
		margin-left: 8px;
		color: inherit;
		font-weight: 700;
	}
	.page-composer {
		max-width: 530px;
		margin: 0 auto;
	}
	/*
	 * Main content area. When shell is visible, content sits below the
	 * 64px Topbar + 48px Menubar (112px total offset).
	 * Max-width 1240px (`--content-max-width`, lifted on ultrawide, #88),
	 * centered, 20px padding: matching Ref/mocks/stream
	 * `max-w-[1240px] mx-auto px-5 py-5`.
	 */
	.content {
		min-height: 100vh; /* fallback: no svh support */
		min-height: 100svh;
	}
	.content.with-shell {
		padding-top: 124px; /* 64px topbar + 48px menubar + 12px breathing room */
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding-left: 20px;
		padding-right: 20px;
		padding-bottom: 40px;
	}
</style>
