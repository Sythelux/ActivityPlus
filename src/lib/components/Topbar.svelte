<script lang="ts">
	import { page } from '$app/state';
	import { auth } from '$lib/stores/auth';
	import { goto } from '$app/navigation';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { isMobilizon, isMobilizonCached } from '$lib/api/events';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import WaffleMenu from '$lib/components/WaffleMenu.svelte';
	import NotificationPanel from '$lib/components/NotificationPanel.svelte';
	import AccountMenu from '$lib/components/AccountMenu.svelte';

	/**
	 * Topbar, 64px global nav bar.
	 * Tokens from Ref/mocks/stream: bg #fbf9f9, border #c2c6d5, height 64px.
	 * Icons only when active (Home icon visible only on /, Explore icon on /explore).
	 * Owns brand, nav, search, share, avatar. Waffle and notifications
	 * are self-contained child components (WaffleMenu, NotificationPanel).
	 */
	const path = $derived(page.url.pathname);
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	const currentUser = $derived($auth.currentUserAccount);

	function isActive(href: string): boolean {
		if (href === '/') return path === '/';
		return path === href || path.startsWith(href + '/');
	}

	// The user's own profile, matching the AccountMenu link.
	const profileHref = $derived(currentUser ? `/accounts/${encodeURIComponent(currentUser.acct)}` : '');

	// Events is only truthful on a Mobilizon instance; until the probe answers
	// (and on every Mastodon-family server) the link stays greyed. Mobilizon is
	// kept out of megalodon's detector, so this is a separate probe.
	let mobilizonProbe = $state(false);
	$effect(() => {
		if (!isAuthenticated) {
			mobilizonProbe = false;
			return;
		}
		const uri = $auth.mastodonServerUri;
		if (!uri) {
			mobilizonProbe = false;
			return;
		}
		const cached = isMobilizonCached(uri);
		if (cached !== null) {
			mobilizonProbe = cached;
			return;
		}
		let cancelled = false;
		isMobilizon(uri)
			.then((value) => {
				if (!cancelled) mobilizonProbe = value;
			})
			.catch(() => {
				if (!cancelled) mobilizonProbe = false;
			});
		return () => {
			cancelled = true;
		};
	});
	const eventsAvailable = $derived(mobilizonProbe);

	// Placeholder search stub
	let searchValue = $state('');
</script>

<header class="topbar">
	<div class="topbar-inner">
		<!-- Left: brand + nav -->
		<div class="topbar-left">
			<a class="brand" href="/">
				<span class="brand-text">Activity</span><span class="brand-plus">+</span>
			</a>

			<nav class="topbar-nav">
				<a
					class="nav-link"
					class:active={isActive('/')}
					class:has-icon={isActive('/')}
					href="/"
				>
					{#if isActive('/')}
						<span class="material-symbols-outlined nav-icon">home</span>
					{/if}
					<span>Home</span>
				</a>

				{#if currentUser}
					<a
						class="nav-link"
						class:active={isActive(profileHref)}
						class:has-icon={isActive(profileHref)}
						href={profileHref}
					>
						{#if isActive(profileHref)}
							<span class="material-symbols-outlined nav-icon">person</span>
						{/if}
						<span>Profile</span>
					</a>
				{:else}
					<span class="nav-link disabled" title={$t(I18nTags.nav.profile_sign_in)} aria-disabled="true">
						<span>Profile</span>
					</span>
				{/if}

				<a
					class="nav-link"
					class:active={isActive('/explore')}
					class:has-icon={isActive('/explore')}
					href="/explore"
				>
					{#if isActive('/explore')}
						<span class="material-symbols-outlined nav-icon">explore</span>
					{/if}
					<span>Explore</span>
				</a>

				<!-- Events: live on Mobilizon, greyed elsewhere (grey-not-hide) -->
				{#if eventsAvailable}
					<a
						class="nav-link"
						class:active={isActive('/events')}
						class:has-icon={isActive('/events')}
						href="/events"
					>
						{#if isActive('/events')}
							<span class="material-symbols-outlined nav-icon">calendar_month</span>
						{/if}
						<span>Events</span>
					</a>
				{:else}
					<span
						class="nav-link disabled"
						title={$t(I18nTags.events.unsupported_hint)}
						aria-disabled="true"
					>
						<span>Events</span>
					</span>
				{/if}

				<a
					class="nav-link"
					class:active={isActive('/groups')}
					class:has-icon={isActive('/groups')}
					href="/groups"
				>
					{#if isActive('/groups')}
						<span class="material-symbols-outlined nav-icon">group</span>
					{/if}
					<span>Groups</span>
				</a>
			</nav>
		</div>

		<!-- Center: search -->
		<div class="topbar-search">
			<div class="search-box">
				<input
					class="search-input"
					type="text"
					placeholder="Search Fediverse"
					bind:value={searchValue}
				/>
				<button class="search-btn" type="button" aria-label="Search">
					<span class="material-symbols-outlined search-btn-icon">search</span>
				</button>
			</div>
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
		<button class="share-btn" type="button" onclick={() => composerTrigger.set('topbar-share')}>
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
	/* Topbar: 64px, #fbf9f9 bg, #c2c6d5 border, Ref/mocks/stream/index.html */
	.topbar {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: 64px;
		z-index: 50;
		background: #fbf9f9;
		border-bottom: 1px solid #c2c6d5;
	}

	.topbar-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 100%;
		padding: 0 16px;
		box-sizing: border-box;
	}

	.topbar-left {
		display: flex;
		align-items: center;
		gap: 24px;
		min-width: 0;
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
		font-size: 22px;
		font-weight: 400;
		color: #1b1c1c;
	}
	/* Raised "+", the same A⁺ idea as the app icon */
	.brand-plus {
		position: relative;
		top: -0.5em;
		margin-left: 1px;
		font-size: 16px;
		font-weight: 700;
		line-height: 1;
		color: var(--brand-mark, #db4437);
	}

	/* Nav links, icons only when active */
	.topbar-nav {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.nav-link {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 8px 10px;
		font-size: 13px;
		font-weight: 600;
		line-height: 18px;
		color: #424753;
		text-decoration: none;
		border-radius: 2px;
		transition: background 0.16s, color 0.16s;
		white-space: nowrap;
	}
	.nav-link:hover {
		background: #f5f3f3;
		text-decoration: none;
	}
	.nav-link.active {
		color: #0058bd;
		border-bottom: 2px solid #0058bd;
		padding-bottom: 6px;
		margin-bottom: -2px;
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
	.nav-icon {
		font-size: 20px;
		font-variation-settings: 'FILL' 1;
	}

	/* Search */
	.topbar-search {
		flex: 1;
		display: flex;
		justify-content: center;
		max-width: 600px;
		padding: 0 16px;
	}
	.search-box {
		display: flex;
		width: 100%;
	}
	.search-input {
		flex: 1;
		height: 32px;
		padding: 0 12px;
		background: #f1f1f1;
		border: 1px solid transparent;
		border-right: none;
		font-size: 13px;
		font-family: inherit;
		outline: none;
		color: #1b1c1c;
	}
	.search-input:focus {
		background: #fff;
		border-color: #4285f4;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}
	.search-input::placeholder {
		color: rgba(0, 0, 0, 0.54);
	}
	.search-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 32px;
		background: #4285f4;
		border: none;
		cursor: pointer;
		transition: background 0.16s;
		flex-shrink: 0;
	}
	.search-btn:hover {
		background: #3367d6;
	}
	.search-btn-icon {
		font-size: 16px;
		color: #fff;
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
		background: #fbf9f9;
		border: 1px solid #c2c6d5;
		border-radius: 2px;
		font-size: 13px;
		font-weight: 700;
		font-family: inherit;
		cursor: pointer;
		color: #1b1c1c;
		transition: background 0.16s, box-shadow 0.16s;
		white-space: nowrap;
	}
	.share-btn:hover {
		background: #f5f3f3;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}
	.share-plus {
		font-size: 18px;
		line-height: 1;
	}
</style>
