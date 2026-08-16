<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '$lib/styles/theme.css';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { applyTheme } from '$lib/themes';
	import ThemePicker from '$lib/components/ThemePicker.svelte';
	import NotificationPanel from '$lib/components/NotificationPanel.svelte';

	let { children } = $props();

	const isLoginRoute = $derived(page.url.pathname === '/login');
	const showDrawer = $derived(!isLoginRoute);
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

<div class="shell">
	{#if showDrawer}
		<aside class="drawer default-theme-bg-color">
			<div class="drawer-inner">
				<div class="drawer-top">
					<a class="brand" href="/">
						<span class="brand-mark primary-theme-bg-color">
							<span class="material-icons">apps</span>
						</span>
						<span class="brand-name">Cuckoo.Plus</span>
					</a>
					{#if isAuthenticated}
						<NotificationPanel />
					{/if}
				</div>

				<nav class="nav">
					<a class="nav-item" class:active={isActive('/')} href="/">
						<span class="material-icons nav-icon">home</span>
						<span class="nav-label">Home</span>
					</a>
					<a class="nav-item" class:active={isActive('/public')} href="/public">
						<span class="material-icons nav-icon">public</span>
						<span class="nav-label">Public</span>
					</a>
					<a class="nav-item" class:active={isActive('/local')} href="/local">
						<span class="material-icons nav-icon">people</span>
						<span class="nav-label">Local</span>
					</a>
					<a class="nav-item" class:active={isActive('/notifications')} href="/notifications">
						<span class="material-icons nav-icon">notifications</span>
						<span class="nav-label">Notifications</span>
					</a>
					<a class="nav-item" class:active={isActive('/circles')} href="/circles">
						<span class="material-icons nav-icon">group_work</span>
						<span class="nav-label">Circles</span>
					</a>
</nav>

			<ThemePicker />

			{#if isAuthenticated && currentUser}
					<div class="drawer-footer">
						<a class="user" href={`/accounts/${encodeURIComponent(currentUser.acct)}`}>
							<img class="user-avatar" src={currentUser.avatar} alt="" />
							<span class="user-meta">
								<span class="user-name">{currentUser.display_name || currentUser.acct}</span>
								<span class="user-acct secondary-read-text-color">@{currentUser.acct}</span>
							</span>
						</a>
						<button class="logout secondary-read-text-color" onclick={logout}>Log out</button>
					</div>
				{/if}
			</div>
		</aside>
	{/if}

	<main class="content" class:with-drawer={showDrawer}>
		{@render children()}
	</main>
</div>

<style>
	.shell {
		min-height: 100vh;
	}

	.drawer {
		position: fixed;
		top: 0;
		left: 0;
		bottom: 0;
		width: 290px;
		z-index: 20;
		border-right: 1px solid var(--border-color);
	}

	.drawer-inner {
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 16px 8px;
		box-sizing: border-box;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px;
		margin-bottom: 16px;
	}

	.drawer-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.drawer-top .brand {
		flex: 1;
		min-width: 0;
		margin-bottom: 16px;
	}
	.drawer-top :global(.bell-btn) {
		margin-bottom: 16px;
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
		font-size: 18px;
		font-weight: 700;
		line-height: 1.2;
		color: var(--text);
	}

	.nav {
		display: flex;
		flex-direction: column;
	}
	.nav-item {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 12px;
		color: var(--text);
		font-size: 15px;
	}
	.nav-item:hover {
		background: rgba(0, 0, 0, 0.04);
		text-decoration: none;
	}
	.nav-item.active {
		color: var(--primary);
		font-weight: 600;
	}
	.nav-icon {
		font-size: 22px;
	}

	.drawer-footer {
		margin-top: auto;
		border-top: 1px solid var(--border-color);
		padding-top: 12px;
	}
	.user {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px;
		color: var(--text);
	}
	.user:hover {
		text-decoration: none;
	}
	.user-avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.user-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.user-name {
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.user-acct {
		font-size: 0.85rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.logout {
		margin-top: 4px;
		padding: 8px;
		width: 100%;
		text-align: left;
		background: none;
		border: none;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 14px;
	}
	.logout:hover {
		text-decoration: underline;
	}

	.content {
		margin-left: 0;
	}

	@media (min-width: 768px) {
		.content.with-drawer {
			margin-left: 290px;
		}
	}
</style>