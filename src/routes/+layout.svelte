<script lang="ts">
	import '$lib/styles/theme.css';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { applyTheme } from '$lib/themes';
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

	// Menubar tabs per route, filters, not nav
	const homeTabs = $derived([
		{ label: 'Following', href: '/', title: 'Home feed (GET /api/v1/timelines/home)' },
		{ label: 'Local', href: '/local', title: 'Local timeline (GET /api/v1/timelines/public?local=true)' },
		{ label: 'Remote', href: '/public/remote', title: 'Remote/federated (GET /api/v1/timelines/public?remote=true)' },
		{ label: 'Public', href: '/public', title: 'Public/federated (GET /api/v1/timelines/public)' },
		{ label: 'Family', href: '/lists/family', title: 'List: Family (GET /api/v1/lists/:id/timelines)' },
		{ label: 'Friends', href: '/lists/friends', title: 'List: Friends' },
		{ label: 'Roomies', href: '/lists/roomies', title: 'List: Roomies' },
		{ label: 'More', href: '/lists', title: 'All lists' },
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

	const isHome = $derived(path === '/' || path.startsWith('/lists') || path.startsWith('/local') || path.startsWith('/public'));
	const isExplore = $derived(path.startsWith('/explore'));

	const menubarTabs = $derived(isExplore ? exploreTabs : homeTabs);
	const menubarActive = $derived(
		isExplore
			? path.startsWith('/explore/hot')
				? '/explore/hot'
				: path.startsWith('/explore/tags')
					? '/explore/tags'
					: path.startsWith('/explore/suggestions')
						? '/explore/suggestions'
						: path.startsWith('/explore/links')
							? '/explore/links'
							: '/explore'
			: path.startsWith('/local')
				? '/local'
				: path.startsWith('/public/remote')
					? '/public/remote'
					: path.startsWith('/public')
						? '/public'
						: path.startsWith('/lists/family')
							? '/lists/family'
							: path.startsWith('/lists/friends')
								? '/lists/friends'
								: path.startsWith('/lists/roomies')
									? '/lists/roomies'
									: path.startsWith('/lists')
										? '/lists'
										: '/'
	);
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
