<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { goto } from '$app/navigation';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		groups,
		loadGroups,
		rememberGroup,
		getRejectedCandidates,
		rememberRejectedCandidates
	} from '$lib/stores/groups';
	import { getFollowing } from '$lib/api';
	import { isDiscoveryPaused } from '$lib/api/rateLimit';
	import {
		accountToGroupSuggestion,
		deriveMyGroupsState,
		groupFilterTerm,
		matchesGroupFilter,
		probeGroupCandidates,
		recheckCandidates
	} from '$lib/api/groups';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import GroupTile from '$lib/components/GroupTile.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let query = $state('');
	// The store starts empty and is only filled client-side, so "you have no
	// groups" is only honest once a fetch has settled, `loading` covers the
	// cold window. `loadGroups` resolves (never rejects) on failure, so this
	// cannot stick.
	let loading = $state(false);
	// Mirrors the issue #49 discovery circuit breaker (shared with Explore):
	// `resolveGroupViaWebFinger` feeds a failing home-server WebFinger probe
	// into it, so a relay that is down (not the documented, expected "does not
	// proxy remote WebFinger" 404, but a real 5xx/network failure) shows the
	// same bail-out notice here instead of Re-check silently reading as "found
	// nothing" every time.
	let rateLimited = $state(false);

	$effect(() => {
		if (!isAuthenticated) return;
		rateLimited = isDiscoveryPaused();
		// `loadGroups` dedupes concurrent calls, and the layout already calls it
		// for the menubar, this is the same request, never a second one.
		loading = true;
		void loadGroups()
			.catch(() => {})
			.finally(() => {
				loading = false;
				rateLimited = isDiscoveryPaused();
			});
	});

	// The store holds tier 1 (follow list flags `group: true`) merged with the
	// persisted tier 2 registry, so a Pleroma group followed from a Mastodon home
	// server is here too. See `$lib/stores/groups.ts`.
	const total = $derived($groups.length);

	/** Local filter, name and/or handle, no request per keystroke. */
	const filter = $derived(groupFilterTerm(query));

	const visible = $derived(
		$groups.filter((account) =>
			matchesGroupFilter(
				{ name: account.display_name || account.username, acct: account.acct },
				filter
			)
		)
	);

	// One of four honest states, the pure decision lives in `$lib/api/groups`
	// so it is testable without a component: a cold store says "loading", a
	// settled empty one says why and links out, and a filter that hid every
	// tile is not mistaken for having no groups.
	//
	// NOT named `state`: a local binding of that name shadows the `$state` rune
	// for TypeScript from the declaration downwards, so every earlier `$state(…)`
	// in this file becomes a circular reference and svelte-check reports a
	// cascade of "implicitly has type any" errors.
	const viewState = $derived(
		deriveMyGroupsState({ loading, total, visible: visible.length, term: filter })
	);

	function openGroup(account: Entity.Account): void {
		void goto(`/groups/${encodeURIComponent(account.id)}`);
	}

	// --- Tier 3, manual only (issue #61) ---
	//
	// Tier 1 (the follow list's `group: true`) and tier 2 (the persisted
	// registry) are free. This is the escape hatch for a group actor the home
	// server does not flag at all: it asks the group's own server over WebFinger,
	// which is one cross-origin request per candidate against a third-party
	// domain. That is why it is a button and not a sweep, an automatic run on
	// page load would be 1-2 requests per followed account, every load.
	let rechecking = $state(false);
	let recheckMessage = $state<string | null>(null);

	// Owns the in-flight probe run: navigating away cancels the cross-origin
	// requests instead of letting them finish against third-party domains.
	// `probeGroupCandidates` has threaded an AbortSignal all the way down to
	// `gateFetch` since it was written, it just never had a controller to
	// abort, so the escape hatch did not exist.
	let recheckAbort: AbortController | null = null;
	$effect(() => () => recheckAbort?.abort());

	async function recheck(): Promise<void> {
		if (rechecking) return;
		const userId = $auth.currentUserAccount?.id;
		if (!userId) return;
		rechecking = true;
		recheckMessage = null;
		const abort = new AbortController();
		recheckAbort = abort;
		try {
			// One extra follow-list walk, the only way to see what the home
			// server did not flag. The probing, not this, is what costs; the
			// candidate list is capped.
			const { accounts } = await getFollowing(userId, { all: true });
			// Skip handles a past run already asked and got a "no" from, otherwise
			// the cap (20, each a cross-origin request) fills from the front of the
			// follow list on every click and Re-check can never reach anything past
			// the same first 20 non-group accounts.
			const candidates = recheckCandidates(accounts, $groups, undefined, getRejectedCandidates());
			if (candidates.accts.length === 0) {
				recheckMessage = $t(I18nTags.groups.recheck_none);
				return;
			}
			const result = await probeGroupCandidates(candidates.accts, abort.signal);
			for (const account of result.found) rememberGroup(account);
			// Only a conclusive "not a Group" is safe to skip forever, a handle
			// that merely failed to resolve this run (flaky relay, 401 on an
			// authorized-fetch server) must stay eligible for the next Re-check.
			rememberRejectedCandidates(result.confirmedNotGroup);
			// A hit needs no message, the grid just grew, which is the feedback.
			if (result.found.length === 0) recheckMessage = $t(I18nTags.groups.recheck_none);
		} catch {
			recheckMessage = $t(I18nTags.groups.recheck_none);
		} finally {
			recheckAbort = null;
			rechecking = false;
			rateLimited = isDiscoveryPaused();
		}
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.mine_title)}, {APP_NAME}</title>
</svelte:head>

<main class="groups-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else}
		<header class="discover-head">
			<h1 class="discover-title">{$t(I18nTags.groups.mine_head)}</h1>
			<div class="head-actions">
				{#if total > 0}
					<div class="filter-row">
						<span class="material-icons filter-icon secondary-read-text-color" aria-hidden="true"
							>search</span
						>
						<input
							class="filter-input"
							type="text"
							placeholder={$t(I18nTags.groups.mine_filter_placeholder)}
							aria-label={$t(I18nTags.groups.mine_filter_aria)}
							bind:value={query}
						/>
					</div>
				{/if}
				<!-- Tier 3: manual only. Each probe is a cross-origin request. -->
				<button
					class="recheck-btn"
					type="button"
					disabled={rechecking}
					title={$t(I18nTags.groups.recheck_title)}
					onclick={() => void recheck()}
				>
					<span class="material-icons" aria-hidden="true">refresh</span>
					{rechecking ? $t(I18nTags.groups.recheck_running) : $t(I18nTags.groups.recheck)}
				</button>
			</div>
		</header>

		<p class="section-hint secondary-read-text-color">{$t(I18nTags.groups.mine_hint)}</p>

		{#if rateLimited}
			<RateLimitNotice empty={total === 0} />
		{/if}

		{#if recheckMessage}
			<p class="section-sub secondary-read-text-color">{recheckMessage}</p>
		{/if}

		{#if viewState === 'loading'}
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.mine_loading)}</p>
		{:else if viewState === 'empty'}
			<!-- Honest empty: say why it is empty and where to go next. -->
			<div class="mine-callout">
				<span class="material-icons mine-callout-icon" aria-hidden="true">info_outline</span>
				<div class="mine-callout-body">
					<p class="mine-callout-text">{$t(I18nTags.groups.mine_empty)}</p>
					<p class="mine-callout-hint secondary-read-text-color">
						{$t(I18nTags.groups.mine_empty_hint)}
					</p>
					<div class="mine-callout-actions">
						<a class="mine-callout-action" href="/groups/suggested">
							<span class="material-icons" aria-hidden="true">search</span>
							{$t(I18nTags.groups.mine_browse_suggested)}
						</a>
						<a class="mine-callout-action secondary" href="/settings">
							<span class="material-icons" aria-hidden="true">settings</span>
							{$t(I18nTags.groups.open_settings)}
						</a>
					</div>
				</div>
			</div>
		{:else if viewState === 'no-matches'}
			<p class="section-sub secondary-read-text-color">
				{$t(I18nTags.groups.no_matches, { term: query.trim() })}
			</p>
		{:else}
			<MasonryGrid itemCount={visible.length}>
				{#each visible as account (account.id)}
					<div class="masonry-item">
						<GroupTile
							suggestion={accountToGroupSuggestion(account)}
							account={account}
							joined
							onview={openGroup}
						/>
					</div>
				{/each}
			</MasonryGrid>
		{/if}
	{/if}
</main>

<style>
	.groups-page {
		padding: 20px 0;
	}

	.discover-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 4px;
	}
	.discover-title {
		margin: 0;
		font-size: 22px;
		font-weight: 300;
		color: var(--text);
	}
	.section-hint {
		margin: 0 0 16px;
		font-size: 13px;
	}

	/* Local filter, narrows the tiles already in the store, never a request. */
	.head-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
	}
	.filter-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 300px;
		max-width: 44vw;
		padding: 5px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: #fff;
	}
	.filter-icon {
		font-size: 18px;
		flex-shrink: 0;
	}
	.filter-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: 14px;
		color: var(--text);
	}

	/* Tier 3 "Re-check", manual, quiet, never a background sweep. */
	.recheck-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: #fff;
		color: var(--secondary-text);
		font-family: var(--font-family);
		font-size: 13px;
		cursor: pointer;
	}
	.recheck-btn .material-icons {
		font-size: 16px;
	}
	.recheck-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.recheck-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: 13px;
	}

	/* Empty state, reads as a tile, not as an apology. */
	.mine-callout {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px 16px;
		border: 1px solid var(--border-color);
		border-left: 4px solid var(--primary);
		border-radius: 2px;
		background-color: var(--dialog-bg);
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.mine-callout-icon {
		flex-shrink: 0;
		font-size: 22px;
		line-height: 1;
		color: var(--primary);
	}
	.mine-callout-body {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.mine-callout-text {
		margin: 0;
		font-size: 14px;
		color: var(--text);
	}
	.mine-callout-hint {
		margin: 6px 0 0;
		font-size: 13px;
		line-height: 1.5;
	}
	.mine-callout-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 12px;
	}
	.mine-callout-action {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 14px;
		border-radius: 4px;
		background-color: var(--primary);
		color: var(--alternate-text);
		font-size: 13px;
		font-weight: 600;
		text-decoration: none;
	}
	.mine-callout-action .material-icons {
		font-size: 16px;
	}
	.mine-callout-action.secondary {
		background: none;
		color: var(--secondary-text);
		border: 1px solid var(--border-color);
	}
	.mine-callout-action:hover {
		text-decoration: none;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.26);
	}
	.mine-callout-action.secondary:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
</style>
