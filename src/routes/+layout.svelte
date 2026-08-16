<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '$lib/styles/theme.css';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { applyTheme } from '$lib/themes';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import NotificationPanel from '$lib/components/NotificationPanel.svelte';

	let { children } = $props();

	const isLoginRoute = $derived(page.url.pathname === '/login');
	// The whole shell (top bar + menu bar) is hidden on /login, it stays
	// full-bleed. Everything else gets the reference shell.
	const showShell = $derived(!isLoginRoute);
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const currentUser = $derived($auth.currentUserAccount);
	const path = $derived(page.url.pathname);

	// Re-apply the active theme's CSS custom properties whenever it changes.
	// Runs in the browser only; until then theme.css's :root fallback (the
	// reference-2013 preset) renders the default look.
	$effect(() => {
		applyTheme($settings.themeName);
	});

	function isActive(href: string): boolean {
		if (href === '/') return path === '/';
		return path === href || path.startsWith(href + '/');
	}

	async function logout(): Promise<void> {
		auth.clearAuth();
		await goto('/');
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="stylesheet" href="/fonts/open-sans.css" />
	<link rel="stylesheet" href="/fonts/material-icons.css" />
</svelte:head>

{#if showShell}
	<!--
		Fixed TOP BAR (reference: `Ref/stitch_duplicate_of_fedi/post_composer/code.html`).
		Left: brand wordmark. Center: search box, a VISUAL STUB for now (wiring
		the search to real results is a later feature). Right: notification bell,
		apps icon, current user's avatar.
	-->
	<header class="top-bar">
		<div class="top-bar-inner">
			<div class="top-bar-left">
				<a class="brand" href="/">
					<span class="brand-mark primary-theme-bg-color">
						<span class="material-icons">apps</span>
					</span>
					<span class="brand-name">Cuckoo.Plus</span>
				</a>

				<div class="search-box" role="search" aria-hidden="true" title={$t(I18nTags.drawer.search_coming_soon)}>
					<span class="material-icons search-icon">search</span>
					<span class="search-placeholder">{$t(I18nTags.drawer.search_placeholder)}</span>
				</div>
			</div>

			<div class="top-bar-actions">
				{#if isAuthenticated}
					<NotificationPanel />
				{/if}
				<button class="circle-btn top-icon-btn" type="button" aria-label={$t(I18nTags.drawer.apps)} title={$t(I18nTags.drawer.apps_coming_soon)}>
					<span class="material-icons">apps</span>
				</button>
				{#if isAuthenticated && currentUser}
					<a class="top-avatar-link" href={`/accounts/${encodeURIComponent(currentUser.acct)}`}>
						<img class="top-avatar" src={currentUser.avatar} alt="" />
					</a>
				{/if}
			</div>
		</div>
	</header>

	<!--
		Left MENU BAR (reference: 256px fixed sidebar below the top bar, nav items
		as pills). Hidden below 768px; the top bar remains.
	-->
	<aside class="menu-bar">
		<nav class="menu-nav" aria-label={$t(I18nTags.drawer.main_navigation)}>
			<a class="menu-item" class:active={isActive('/')} href="/">
				<span class="material-icons menu-icon">home</span>
				<span class="menu-label">{$t(I18nTags.drawer.home)}</span>
			</a>
			<a class="menu-item" class:active={isActive('/public')} href="/public">
				<span class="material-icons menu-icon">public</span>
				<span class="menu-label">{$t(I18nTags.drawer.public)}</span>
			</a>
			<a class="menu-item" class:active={isActive('/local')} href="/local">
				<span class="material-icons menu-icon">people</span>
				<span class="menu-label">{$t(I18nTags.drawer.local)}</span>
			</a>
			<a class="menu-item" class:active={isActive('/notifications')} href="/notifications">
				<span class="material-icons menu-icon">notifications</span>
				<span class="menu-label">{$t(I18nTags.drawer.notifications)}</span>
			</a>
			<a class="menu-item" class:active={isActive('/circles')} href="/circles">
				<span class="material-icons menu-icon">group_work</span>
				<span class="menu-label">{$t(I18nTags.drawer.circles)}</span>
			</a>
			<a class="menu-item" class:active={isActive('/settings')} href="/settings">
				<span class="material-icons menu-icon">settings</span>
				<span class="menu-label">{$t(I18nTags.drawer.settings)}</span>
			</a>
		</nav>

		{#if isAuthenticated && currentUser}
			<div class="menu-footer">
				<a class="menu-user" href={`/accounts/${encodeURIComponent(currentUser.acct)}`}>
					<img class="menu-user-avatar" src={currentUser.avatar} alt="" />
					<span class="menu-user-name">{currentUser.display_name || currentUser.acct}</span>
				</a>
				<button class="menu-logout secondary-read-text-color" onclick={logout}>{$t(I18nTags.drawer.logout)}</button>
			</div>
		{/if}
	</aside>
{/if}

<!--
	MAIN: offset below the top bar (pt-24 ≈ 96px) and beside the menu bar
	(md:pl-72 ≈ 288px = 256px sidebar + 32px breathing room), horizontally
	padded (pr-6), centered with a max-width cap (max-w-5xl ≈ 1024px) + mx-auto.
	`box-sizing: content-box` keeps the 1024px cap on the CONTENT region so the
	waterfall sees a ~1000px container on desktop and falls into 2 columns.
-->
<main class="content" class:with-shell={showShell}>
	{@render children()}
</main>

<style>
	/* ---------------------------------------------------------------
	 * Top bar, fixed, translucent theme background, backdrop blur.
	 * Reference: `fixed top-0 w-full z-50 bg-white/70 backdrop-blur-md
	 * shadow-sm` with a flex row (px-6 py-2, items-center justify-between).
	 * ------------------------------------------------------------- */
	.top-bar {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: 52px;
		z-index: 50;
		background: color-mix(in srgb, var(--dialog-bg) 72%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
	}

	.top-bar-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		height: 100%;
		padding: 8px 24px; /* px-6 py-2 */
		box-sizing: border-box;
	}

	.top-bar-left {
		display: flex;
		align-items: center;
		gap: 32px; /* gap-8 */
		min-width: 0;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-shrink: 0;
	}
	.brand:hover {
		text-decoration: none;
	}
	.brand-mark {
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--alternate-text);
	}
	.brand-name {
		font-size: 20px;
		font-weight: 700;
		line-height: 1.2;
		color: var(--primary);
		white-space: nowrap;
	}

	/* Search, visual stub (real search is a later feature). Reference:
	 * `hidden md:flex items-center bg-zinc-100 rounded-lg px-3 py-1.5 w-96`. */
	.search-box {
		display: none;
		align-items: center;
		gap: 8px;
		width: 384px; /* w-96 */
		max-width: 100%;
		padding: 6px 12px; /* px-3 py-1.5 */
		border-radius: 8px; /* rounded-lg */
		background: color-mix(in srgb, var(--text) 7%, transparent);
		color: var(--secondary-text);
	}
	.search-icon {
		font-size: 20px;
		flex-shrink: 0;
	}
	.search-placeholder {
		font-size: 14px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.top-bar-actions {
		display: flex;
		align-items: center;
		gap: 16px; /* gap-4 */
		flex-shrink: 0;
	}
	.top-bar-actions :global(.circle-btn) {
		margin: 0;
		background: none;
		color: var(--text);
	}
	.top-bar-actions :global(.circle-btn:hover) {
		box-shadow: none;
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.top-avatar-link {
		display: flex;
	}
	.top-avatar {
		width: 32px; /* w-8 */
		height: 32px; /* h-8 */
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}

	/* ---------------------------------------------------------------
	 * Menu bar, fixed left, 256px, below the top bar. Reference:
	 * `hidden md:flex flex-col w-64 h-screen fixed left-0 pt-20`.
	 * ------------------------------------------------------------- */
	.menu-bar {
		display: none;
		flex-direction: column;
		position: fixed;
		top: 0;
		left: 0;
		bottom: 0;
		width: 256px; /* w-64, MENU_BAR_DESKTOP_WIDTH */
		z-index: 40;
		background: var(--dialog-bg);
		border-right: 1px solid var(--border-color);
		padding-top: 80px; /* pt-20, clears the 52px top bar + breathing room */
		box-sizing: border-box;
	}

	.menu-nav {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 8px 0 0;
	}

	/* Nav pills, reference: `flex items-center gap-4 py-3 pl-6 rounded-r-full`
	 * with `text-sm font-semibold tracking-wide`. Active item gets a
	 * primary-tinted background + primary text (ref: bg-red-50 + text-red-700,
	 * themed with --primary via color-mix). */
	.menu-item {
		display: flex;
		align-items: center;
		gap: 16px; /* gap-4 */
		padding: 12px 12px 12px 24px; /* py-3 pl-6 */
		border-radius: 0 9999px 9999px 0; /* rounded-r-full */
		font-size: 14px; /* text-sm */
		font-weight: 600; /* font-semibold */
		letter-spacing: 0.025em; /* tracking-wide */
		color: var(--secondary-text);
		transition: background 0.15s, color 0.15s;
	}
	.menu-item:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
		text-decoration: none;
	}
	.menu-item.active {
		background: color-mix(in srgb, var(--primary) 10%, transparent);
		color: var(--primary);
	}
	.menu-icon {
		font-size: 22px;
		flex-shrink: 0;
	}
	.menu-label {
		white-space: nowrap;
	}

	.menu-footer {
		margin-top: auto;
		border-top: 1px solid var(--border-color);
		padding: 12px 8px 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.menu-user {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		color: var(--text);
	}
	.menu-user:hover {
		text-decoration: none;
	}
	.menu-user-avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.menu-user-name {
		font-size: 14px;
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.menu-logout {
		margin-top: 4px;
		padding: 8px 12px;
		width: 100%;
		text-align: left;
		background: none;
		border: none;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 14px;
	}
	.menu-logout:hover {
		text-decoration: underline;
	}

	/* ---------------------------------------------------------------
	 * Main, reference: `pt-24 md:pl-72 pr-6 pb-12 max-w-5xl mx-auto
	 * min-h-screen`. content-box sizing keeps the max-width on the content
	 * region (padding outside it), so the waterfall measures ~1000px on
	 * desktop and fits 2 columns (min card 356px).
	 * ------------------------------------------------------------- */
	.content {
		min-height: 100vh;
	}
	.content.with-shell {
		box-sizing: content-box;
		margin: 0 auto;
		max-width: 1024px; /* max-w-5xl */
		padding: 96px 24px 48px 0; /* pt-24 pr-6 pb-12 */
	}

	@media (min-width: 768px) {
		.menu-bar {
			display: flex;
		}
		.search-box {
			display: flex;
		}
		.content.with-shell {
			padding-left: 288px; /* md:pl-72 = 256px sidebar + 32px breathing room */
		}
	}
</style>