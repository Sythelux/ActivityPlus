<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { getSuggestedPeople, isDiscoveryPaused } from '$lib/api/discovery';
	import { discoverGroups, resolveGroupAcct, uniqueSuggestions, type GroupSuggestion } from '$lib/api/groups';
	import AccountTile from '$lib/components/AccountTile.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * People + suggested groups (/explore/suggestions), issue #49.
	 *
	 * People come from `GET /api/v1/suggestions`, falling back to the profile
	 * directory when the endpoint is missing (GTS: suggestions 404 →
	 * directory). The source hint discloses which path was used. Groups come
	 * from the Settings group providers (same `discoverGroups` as /groups).
	 * Rate-limited → bail out with a notice (no directory fallback either).
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	type PeopleResult = Awaited<ReturnType<typeof getSuggestedPeople>>;

	let accounts = $state<PeopleResult['accounts']>([]);
	let peopleSource = $state<PeopleResult['source'] | null>(null);
	// Start as loading so first paint never flashes the empty state (see Hot).
	let peopleLoading = $state(true);
	let peopleError = $state<string | null>(null);
	let rateLimited = $state(false);

	let groupSuggestions = $state<GroupSuggestion[]>([]);
	let groupsLoading = $state(false);

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		const providers = $settings.groupProviders;
		let cancelled = false;

		if (isDiscoveryPaused()) {
			rateLimited = true;
			peopleLoading = false;
			groupsLoading = false;
			return;
		}
		rateLimited = false;

		void (async () => {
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
			{#if peopleSource}
				<p class="source-hint secondary-read-text-color">
					{peopleSource === 'suggestions'
						? $t(I18nTags.explore.people_source_suggestions)
						: $t(I18nTags.explore.people_source_directory)}
				</p>
			{/if}
		</header>

		{#if rateLimited}
			<div class="notice-row">
				<RateLimitNotice empty={accounts.length === 0 && !peopleLoading} />
			</div>
		{/if}

		<section class="section" aria-label={$t(I18nTags.explore.people_title)}>
			{#if peopleLoading}
				<p class="status-hint">{$t(I18nTags.explore.people_loading)}</p>
			{:else if peopleError && !rateLimited}
				<p class="status-hint error">{peopleError}</p>
			{:else if accounts.length === 0}
				{#if !rateLimited}
					<p class="status-hint">{$t(I18nTags.explore.people_empty)}</p>
				{/if}
			{:else}
				<div class="people-grid">
					{#each accounts as account (account.id)}
						<AccountTile {account} />
					{/each}
				</div>
			{/if}
		</section>

		<section class="section groups-section" aria-label={$t(I18nTags.explore.groups_title)}>
			<h2 class="section-title">{$t(I18nTags.explore.groups_title)}</h2>
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.explore.groups_sub)}</p>
			{#if $settings.groupProviders.length === 0}
				<p class="section-sub secondary-read-text-color">
					{$t(I18nTags.explore.groups_empty)}
					<a href="/settings">{$t(I18nTags.explore.groups_open_settings)}</a>
				</p>
			{:else if groupsLoading}
				<p class="section-sub secondary-read-text-color">{$t(I18nTags.explore.loading)}</p>
			{:else if groupSuggestions.length === 0}
				<p class="section-sub secondary-read-text-color">{$t(I18nTags.explore.groups_empty)}</p>
			{:else}
				<div class="chips">
					{#each groupSuggestions as suggestion (suggestion.acct)}
						<button class="chip" type="button" onclick={() => void openGroup(suggestion)}>
							{#if suggestion.avatar}
								<img class="chip-avatar" src={suggestion.avatar} alt="" loading="lazy" />
							{/if}
							{suggestion.name || `@${suggestion.acct}`}
						</button>
					{/each}
				</div>
			{/if}
		</section>
	{/if}
</main>

<style>
	.people-page {
		max-width: 960px;
		margin: 0 auto;
		padding-top: 8px;
	}

	.page-header {
		margin-bottom: 16px;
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
	.source-hint {
		margin: 8px 0 0;
		font-size: 12px;
	}
	.notice-row {
		margin-bottom: 16px;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	.section {
		margin-bottom: 28px;
	}
	.section-title {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: 13px;
	}

	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 10px;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 9999px;
		background: none;
		padding: 6px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		cursor: pointer;
	}
	.chip:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.chip-avatar {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		object-fit: cover;
		margin-right: 6px;
		vertical-align: middle;
	}
</style>
