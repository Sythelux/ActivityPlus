<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveGroupProviders } from '$lib/config';
	import { getPeopleYouMightKnow, getSuggestedPeople, isDiscoveryPaused } from '$lib/api/discovery';
	import { discoverGroups, resolveGroupAcct, uniqueSuggestions, type GroupSuggestion } from '$lib/api/groups';
	import AccountTile from '$lib/components/AccountTile.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import type { Entity } from 'megalodon';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * People + suggested groups (/explore/suggestions): issue #49.
	 *
	 * A "people you might know" row on top (friends of friends ranked by past
 * interaction: the same cached lookup as Discover's widget, so opening this
 * page right after Discover costs no extra requests).
 *
 * People come from `GET /api/v1/suggestions`, falling back to the profile
	 * directory when the endpoint is missing (GTS: suggestions 404 →
	 * directory). The source hint discloses which path was used. Groups come
	 * from the Settings group providers (same `discoverGroups` as /groups).
	 * Rate-limited → bail out with a notice (no directory fallback either).
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));
	// Group providers cascade: admin-set ones (locked) plus the user's own.
	const groupProviders = $derived(
		effectiveGroupProviders($settings.groupProviders, $adminConfig.groupProviders)
	);

	type PeopleResult = Awaited<ReturnType<typeof getSuggestedPeople>>;

	let accounts = $state<PeopleResult['accounts']>([]);
	let peopleSource = $state<PeopleResult['source'] | null>(null);
	// Start as loading so first paint never flashes the empty state (see Hot).
	let peopleLoading = $state(true);
	let peopleError = $state<string | null>(null);
	let rateLimited = $state(false);

	let mightKnow = $state<Entity.Account[]>([]);

	let groupSuggestions = $state<GroupSuggestion[]>([]);
	let groupsLoading = $state(false);

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		const providers = groupProviders;
		let cancelled = false;

		if (isDiscoveryPaused()) {
			rateLimited = true;
			peopleLoading = false;
			groupsLoading = false;
			return;
		}
		rateLimited = false;

		void (async () => {
			// Cache-first; a miss runs the bounded lookup shared with Discover.
			// Not awaited, so server suggestions don't wait behind it.
			void getPeopleYouMightKnow(24)
				.then((people) => {
					if (!cancelled) mightKnow = people.map((p) => p.account);
				})
				.catch(() => {
					// row stays hidden
				});

			peopleLoading = true;
			peopleError = null;
			try {
				const result = await getSuggestedPeople(20);
				if (cancelled) return;
				rateLimited = result.rateLimited;
				if (result.accounts.length > 0 || !result.rateLimited) {
					accounts = result.accounts;
					peopleSource = result.source;
				}
			} catch (err: unknown) {
				if (cancelled) return;
				rateLimited = isDiscoveryPaused();
				if (!rateLimited) peopleError = err instanceof Error ? err.message : String(err);
			} finally {
				if (!cancelled) peopleLoading = false;
			}

			// Abort the groups stage when a 429 tripped the breaker above.
			if (cancelled || isDiscoveryPaused()) {
				rateLimited = isDiscoveryPaused() || rateLimited;
				return;
			}
			if (providers.length > 0) {
				groupsLoading = true;
				try {
					const results = await discoverGroups(providers);
					if (cancelled) return;
					groupSuggestions = uniqueSuggestions(results.flatMap((r) => r.suggestions)).slice(0, 12);
				} catch {
					// empty state
				} finally {
					if (!cancelled) groupsLoading = false;
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	/** Resolve a suggested group handle and open its page. */
	async function openGroup(suggestion: GroupSuggestion): Promise<void> {
		try {
			const account = await resolveGroupAcct(suggestion.acct);
			await goto(`/groups/${encodeURIComponent(account.id)}`);
		} catch {
			// Unreachable provider, ignore.
		}
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.explore.people_title)}, {APP_NAME}</title>
</svelte:head>

<main class="people-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.explore.sign_in)}</p>
	{:else}
		<header class="page-header">
			<span class="page-eyebrow primary-text-color">{$t(I18nTags.explore.title)}</span>
			<h1 class="page-title">{$t(I18nTags.explore.people_title)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.explore.people_sub)}</p>
		</header>

		{#if rateLimited}
			<div class="notice-row">
				<RateLimitNotice empty={accounts.length === 0 && !peopleLoading} />
			</div>
		{/if}

		<!-- People you might know (friends of friends, cached lookup) -->
		{#if mightKnow.length > 0}
			<section class="section">
				<div class="widget-head">
					<h2 class="widget-title">
						{$t(I18nTags.explore.people_you_might_know, { count: mightKnow.length })}
					</h2>
				</div>
				<div class="people-grid">
					{#each mightKnow as account (account.id)}
						<AccountTile {account} />
					{/each}
				</div>
			</section>
		{/if}

		<!-- Server suggestions / directory fallback -->
		<section class="section">
			<div class="widget-head">
				<h2 class="widget-title">{$t(I18nTags.explore.people_server_title)}</h2>
			</div>
			{#if peopleSource}
				<p class="widget-sub secondary-read-text-color">
					{peopleSource === 'suggestions'
						? $t(I18nTags.explore.people_source_suggestions)
						: $t(I18nTags.explore.people_source_directory)}
				</p>
			{/if}
			{#if peopleLoading}
				<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.people_loading)}</p>
			{:else if peopleError && !rateLimited}
				<p class="widget-empty error">{peopleError}</p>
			{:else if accounts.length === 0}
				{#if !rateLimited}
					<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.people_empty)}</p>
				{/if}
			{:else}
				<div class="people-grid">
					{#each accounts as account (account.id)}
						<AccountTile {account} />
					{/each}
				</div>
			{/if}
		</section>

		<!-- Suggested groups: Discover's mid-size hint-tile shape -->
		<section class="section" aria-label={$t(I18nTags.explore.groups_title)}>
			<div class="widget-head">
				<h2 class="widget-title">{$t(I18nTags.explore.groups_title)}</h2>
				<a class="widget-more" href="/groups">{$t(I18nTags.explore.see_all)}</a>
			</div>
			<p class="widget-sub secondary-read-text-color">{$t(I18nTags.explore.groups_sub)}</p>
			{#if groupProviders.length === 0}
				<p class="widget-empty secondary-read-text-color">
					{$t(I18nTags.explore.groups_empty)}
					<a href="/settings/services">{$t(I18nTags.explore.groups_open_settings)}</a>
				</p>
			{:else if groupsLoading}
				<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.loading)}</p>
			{:else if groupSuggestions.length === 0}
				<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.groups_empty)}</p>
			{:else}
				<div class="tile-grid">
					{#each groupSuggestions as suggestion (suggestion.acct)}
						<button
							class="group-tile dialog-theme-bg-color"
							type="button"
							onclick={() => void openGroup(suggestion)}
						>
							{#if suggestion.avatar}
								<img class="group-avatar" src={suggestion.avatar} alt="" loading="lazy" />
							{:else}
								<span class="material-symbols-outlined group-avatar group-avatar-fallback primary-text-color">groups</span>
							{/if}
							<span class="group-body">
								<span class="group-name primary-read-text-color">{suggestion.name || `@${suggestion.acct}`}</span>
								<span class="group-sub secondary-read-text-color">
									@{suggestion.acct}{#if suggestion.followers_count != null}
										· {$t(
											suggestion.followers_count === 1
												? I18nTags.groups.member_one
												: I18nTags.groups.member_many,
											{ count: suggestion.followers_count }
										)}{/if}
								</span>
							</span>
							<span class="material-symbols-outlined group-chevron secondary-read-text-color">chevron_right</span>
						</button>
					{/each}
				</div>
			{/if}
		</section>
	{/if}
</main>

<style>
	/* Same width, header and card tokens as Discover (/explore). */
	.people-page {
		padding-top: 8px;
	}

	.page-header {
		margin-bottom: 16px;
		max-width: 720px;
	}
	.page-eyebrow {
		display: block;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		margin-bottom: 4px;
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}
	.notice-row {
		margin-bottom: 20px;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.error {
		color: var(--error);
	}

	/* Sections sit on the page; only the tiles inside are cards. */
	.section {
		margin-bottom: 28px;
	}
	.widget-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}
	.widget-title {
		margin: 0;
		font-size: 14px;
		font-weight: 700;
		color: var(--text);
	}
	.widget-more {
		font-size: 12px;
		font-weight: 600;
		color: var(--link, #1a73e8);
		text-decoration: none;
		flex-shrink: 0;
	}
	.widget-more:hover {
		text-decoration: underline;
	}
	.widget-sub {
		margin: 0 0 8px;
		font-size: 12px;
	}
	.widget-empty {
		margin: 0;
		font-size: 13px;
	}

	/* Same columns as the group tiles so every section lines up. */
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(356px, 100%), 1fr));
		gap: 10px 24px;
	}

	/* Groups: Discover's hint-tile shape, one column per status-card width. */
	.tile-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(356px, 100%), 1fr));
		gap: 20px 24px;
	}
	.group-tile {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		transition: box-shadow 0.2s;
		font-family: var(--font-family);
		text-align: left;
		color: inherit;
		cursor: pointer;
		min-width: 0;
	}
	.group-tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.group-avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.group-avatar-fallback {
		display: grid;
		place-items: center;
		font-size: 24px;
	}
	.group-body {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}
	.group-name {
		font-size: 14px;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.group-sub {
		font-size: 12px;
		margin-top: 2px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.group-chevron {
		font-size: 20px;
		flex-shrink: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.group-tile {
			transition: none;
		}
	}
</style>
