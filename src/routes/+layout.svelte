<script lang="ts">
	import '$lib/styles/theme.css';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { lists, loadLists } from '$lib/stores/lists';
	import { groups, loadGroups } from '$lib/stores/groups';
	import { applyTheme } from '$lib/themes';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import Topbar from '$lib/components/Topbar.svelte';
	import Menubar from '$lib/components/Menubar.svelte';
	import { getDetectedSNS } from '$lib/api';
	import { discoveryTabSupport } from '$lib/api/discovery';

	let { children } = $props();

	const isLoginRoute = $derived(page.url.pathname === '/login');
	const showShell = $derived(!isLoginRoute);
	const isAuthenticated = $derived(Boolean($auth.accessToken));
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
		applyTheme($settings.themeName);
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

	// Menubar tabs are filters, not nav. List tabs are the user's real lists
	// (capped, then "More" → /lists), no fabricated entries.
	type TabItem = { label: string; href: string; icon?: string; disabled?: boolean; title?: string };

	/** How many list tabs fit before they collapse into the "More" tab. */
	const LIST_TAB_CAP = 3;

	/** How many group tabs fit before they collapse into the "More" tab. */
	const GROUP_TAB_CAP = 3;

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

	// On `/groups` the menubar filters into the groups the user is subscribed
	// to (following a Group actor = membership), capped, then "More" → the
	// Discover Groups page (`/groups`).
	const groupTabs = $derived<TabItem[]>(
		isAuthenticated
			? $groups.slice(0, GROUP_TAB_CAP).map((group) => {
					const name = group.display_name || group.username;
					return {
						label: name,
						href: `/groups/${encodeURIComponent(group.id)}`,
						title: $t(I18nTags.groups.menubar_group_title, { name })
					};
				})
			: []
	);

	const groupsMoreTab = $derived<TabItem[]>([
		{
			label: $t(I18nTags.groups.menubar_more),
			href: '/groups',
			title: $t(I18nTags.groups.menubar_more_title)
		}
	]);

	const groupsTabs = $derived<TabItem[]>([...groupTabs, ...groupsMoreTab]);

	const isHome = $derived(path === '/' || path.startsWith('/lists') || path.startsWith('/local') || path.startsWith('/public'));
	const isExplore = $derived(path.startsWith('/explore'));
	const isGroups = $derived(path.startsWith('/groups'));

	// On Settings the sub bar shows a single "⚙ Settings" label, not stream
	// filters (docs/research/reference-2013-2013-settings.md §1). This mirrors
	// the profile's per-route sub bar.
	const isSettings = $derived(path.startsWith('/settings'));
	const settingsTabs = $derived<TabItem[]>([
		{
			label: $t(I18nTags.drawer.settings),
			href: '/settings',
			icon: 'settings',
			title: $t(I18nTags.settings.page_sub)
		}
	]);

	// On a profile the sub bar shows the profile's own tabs, not stream filters
	// (docs/research/reference-2013-2013-profile.md §1). Posts is the default tab
	// and lives at the base `/accounts/<acct>` path.
	const isProfile = $derived(path.startsWith('/accounts/'));
	const profileBase = $derived.by(() => {
		const segment = path.slice('/accounts/'.length).split('/')[0];
		return `/accounts/${segment}`;
	});
	const profileTabs = $derived<TabItem[]>([
		{
			label: $t(I18nTags.profile.posts),
			href: profileBase,
			title: 'Profile posts (GET /api/v1/accounts/:id/statuses)'
		},
		{ label: $t(I18nTags.profile.about), href: `${profileBase}/about`, title: 'About this profile' },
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
						: homeTabs
	);

	/** Longest tab href the current path matches (exact or as a subpath). */
	function activeHrefFor(tabs: TabItem[], pathname: string): string {
		let best = '';
		for (const tab of tabs) {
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

	const menubarActive = $derived(activeHrefFor(menubarTabs, path));
</script>

<svelte:head>
	<link rel="stylesheet" href="/fonts/open-sans.css" />
	<link rel="stylesheet" href="/fonts/material-icons.css" />
	<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet" />
	<link href="https://fonts.googleapis.com/css2?family=Roboto+Flex:opsz,wght@8..144,400;8..144,600;8..144,700&display=swap" rel="stylesheet" />
</svelte:head>

{#if showShell}
	<Topbar />
	<Menubar tabs={menubarTabs} activeHref={menubarActive} />
{/if}

<main class="content" class:with-shell={showShell}>
	{@render children()}
</main>

<style>
	/*
	 * Main content area. When shell is visible, content sits below the
	 * 64px Topbar + 48px Menubar (112px total offset).
	 * Max-width 1240px, centered, 20px padding, matching Ref/mocks/stream
	 * `max-w-[1240px] mx-auto px-5 py-5`.
	 */
	.content {
		min-height: 100vh;
	}
	.content.with-shell {
		padding-top: 124px; /* 64px topbar + 48px menubar + 12px breathing room */
		max-width: 1240px;
		margin: 0 auto;
		padding-left: 20px;
		padding-right: 20px;
		padding-bottom: 40px;
	}
</style>
