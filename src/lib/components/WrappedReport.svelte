<script lang="ts">
	import { onMount } from 'svelte';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import {
		generate,
		getLatestReport,
		getReport,
		markRead,
		DEFAULT_RETRY_SECONDS,
		type AnnualReportResponse
	} from '$lib/api/wrapped';
	import { getSeasonYear, getWrappedState } from '$lib/wrapped/season';
	import { resolveArchetype } from '$lib/wrapped/archetypes';
	import { readWrappedRevealed, writeWrappedRevealed } from '$lib/stores/wrappedReveal';
	import WrappedArchetypeArt from '$lib/components/WrappedArchetypeArt.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';

	/**
	 * One year's report, from the server that built it. `year` pins a stored
	 * year (read any time of year: the season gates building, not reading);
	 * without it the season year wins, else the most recent report there is.
	 *
	 * A schema 1 report (older servers) shows the year, the archetype and the
	 * link only: its richer fields are never invented here.
	 */
	let { year: pinned = null }: { year?: number | null } = $props();

	let loading = $state(true);
	let data = $state<AnnualReportResponse | null>(null);
	let seasonYear = $state<number | null>(null);
	let canBuild = $state(false);
	let building = $state(false);

	const report = $derived(data?.report ?? null);
	const account = $derived(
		data ? (data.accounts.find((a) => a.id === data!.report.account_id) ?? $auth.currentUserAccount) : null
	);
	const archetype = $derived(report ? resolveArchetype(report.data.archetype) : null);
	const v2 = $derived(report?.schema_version === 2 ? report.data : null);
	const postCount = $derived(v2 ? v2.time_series.reduce((n, m) => n + m.statuses, 0) : 0);
	const followerCount = $derived(v2 ? v2.time_series.reduce((n, m) => n + m.followers, 0) : 0);
	const hashtag = $derived(v2?.top_hashtags[0] ?? null);
	const topStatus = $derived<Entity.Status | null>(
		v2?.top_statuses.by_reblogs ? (data?.statuses.find((s) => s.id === v2.top_statuses.by_reblogs) ?? null) : null
	);
	let revealed = $state(false);
	let copied = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	async function load(): Promise<void> {
		loading = true;
		seasonYear = await getSeasonYear();
		let found: AnnualReportResponse | null = null;
		if (pinned !== null) found = await getReport(pinned);
		else {
			if (seasonYear !== null) found = await getReport(seasonYear);
			found ??= await getLatestReport();
		}
		data = found;
		revealed = found ? readWrappedRevealed(found.report.account_id, found.report.year) : false;
		if (found) markRead(found.report.year);
		else if (pinned === null && seasonYear !== null) {
			const s = await getWrappedState(seasonYear);
			canBuild = s?.state === 'eligible';
		}
		loading = false;
	}

	async function build(): Promise<void> {
		if (seasonYear === null || building) return;
		const result = await generate(seasonYear, seasonYear);
		if (!result.accepted) return;
		building = true;
		let wait = result.retry ?? DEFAULT_RETRY_SECONDS;
		for (let i = 0; i < 30 && building; i++) {
			await new Promise((r) => setTimeout(r, Math.max(1, wait) * 1000));
			const s = await getWrappedState(seasonYear);
			if (s?.retry) wait = s.retry;
			if (s?.state === 'available') {
				building = false;
				canBuild = false;
				await load();
				return;
			}
		}
		building = false;
	}

	function reveal(): void {
		if (!report) return;
		revealed = true;
		writeWrappedRevealed(report.account_id, report.year);
	}

	async function copyLink(): Promise<void> {
		if (!report?.share_url) return;
		try {
			await navigator.clipboard.writeText(report.share_url);
		} catch {
			return;
		}
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), 2500);
	}

	function share(): void {
		if (!report) return;
		const line = archetype
			? $t(I18nTags.wrapped.page_share_text, { year: report.year, name: $t(archetype.nameTag) })
			: $t(I18nTags.wrapped.page_share_text_plain, { year: report.year });
		const parts = [line, report.share_url ?? '', `#Wrapstodon${report.year}`].filter(Boolean);
		composerDraft.set(parts.join('\n'));
		composerTrigger.set('topbar-share');
	}

	onMount(() => {
		if ($auth.accessToken) void load();
		else loading = false;
		return () => clearTimeout(copiedTimer);
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.wrapped.page_title)}</title>
</svelte:head>

<div class="page-frame page-frame--card">
	{#if loading}
		<EmptyState tone="loading" title={$t(I18nTags.wrapped.page_loading)} />
	{:else if !report}
		<EmptyState
			icon="auto_awesome"
			title={$t(I18nTags.wrapped.page_empty_title)}
			description={canBuild && seasonYear !== null
				? $t(I18nTags.wrapped.page_empty_build, { year: seasonYear })
				: $t(I18nTags.wrapped.page_empty_unavailable)}
		>
			{#if canBuild}
				<button type="button" class="primary-action primary-theme-bg-color" disabled={building} aria-busy={building} onclick={build}>
					{building ? $t(I18nTags.wrapped.tile_building) : $t(I18nTags.wrapped.tile_build)}
				</button>
			{/if}
		</EmptyState>
	{:else}
		<div class="stack">
			<header class="head">
				<div class="ident">
					<h1 class="who">{account?.display_name || account?.username || ''}</h1>
					<p class="meta secondary-read-text-color">
						{#if account}<span>@{account.acct}</span>{/if}
						<span>{$t(I18nTags.wrapped.page_header_year, { year: report.year })}</span>
					</p>
				</div>
				<div class="actions">
					<button type="button" class="primary-action primary-theme-bg-color" onclick={share}>
						{$t(I18nTags.wrapped.page_share)}
					</button>
					{#if report.share_url}
						<button type="button" class="secondary-action" onclick={copyLink}>
							{$t(I18nTags.wrapped.page_copy_link)}
						</button>
						<a class="link" href={report.share_url} target="_blank" rel="noopener noreferrer">
							{$t(I18nTags.wrapped.page_open_server)}
						</a>
					{/if}
				</div>
			</header>

			<section class="card card-surface" aria-labelledby="wrapped-archetype">
				<h2 id="wrapped-archetype" class="title">{$t(I18nTags.wrapped.page_archetype_title)}</h2>
				{#if archetype}
					<div class="archetype">
						<WrappedArchetypeArt archetype={archetype.value} avatar={account?.avatar ?? null} {revealed} />
						<div class="archetype-text">
							{#if revealed}
								<p class="archetype-name">{$t(archetype.nameTag)}</p>
								<p class="body">{$t(archetype.descTag)}</p>
							{:else}
								<p class="archetype-name">{$t(I18nTags.wrapped.page_archetype_hidden)}</p>
								<button type="button" class="primary-action primary-theme-bg-color reveal" onclick={reveal}>
									{$t(I18nTags.wrapped.page_reveal)}
								</button>
							{/if}
						</div>
					</div>
				{/if}
				{#if report.schema_version === 1}
					<p class="note secondary-read-text-color">{$t(I18nTags.wrapped.page_legacy_note)}</p>
				{/if}
			</section>

			{#if v2}
				<div class="tiles">
					<section class="card stat-tile card-surface">
						<p class="num">{followerCount.toLocaleString()}</p>
						<p class="label">{$t(I18nTags.wrapped.page_stat_followers, { count: followerCount })}</p>
					</section>
					<section class="card stat-tile card-surface">
						<p class="num">{postCount.toLocaleString()}</p>
						<p class="label">{$t(I18nTags.wrapped.page_stat_posts)}</p>
					</section>
				</div>
				{#if hashtag}
					<section class="card stat-tile card-surface">
						<p class="num tag">#{hashtag.name}</p>
						<p class="label">{$t(I18nTags.wrapped.page_stat_hashtag, { count: hashtag.count })}</p>
					</section>
				{/if}

				{#if topStatus}
					<section class="post" aria-labelledby="wrapped-post">
						<h2 id="wrapped-post" class="title">{$t(I18nTags.wrapped.page_post_title)}</h2>
						<p class="boosted secondary-read-text-color">
							{$t(I18nTags.wrapped.page_boosted, { count: topStatus.reblogs_count })}
						</p>
						<StatusCard status={topStatus} />
					</section>
				{/if}
			{/if}
		</div>
	{/if}
</div>

{#if copied}
	<Notice tone="success" placement="floating">{$t(I18nTags.wrapped.page_link_copied)}</Notice>
{/if}

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 16px;
	}
	.ident {
		min-width: 0;
	}
	.who {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 700;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.meta {
		margin: 2px 0 0;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		font-size: var(--type-small-size);
	}
	.card {
		box-sizing: border-box;
		padding: 14px 16px 16px;
		border-top: 3px solid var(--area-profile);
		min-width: 0;
	}
	.title {
		margin: 0 0 10px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.archetype {
		display: flex;
		gap: 16px;
		align-items: center;
	}
	.archetype-text {
		min-width: 0;
	}
	.archetype-name {
		margin: 0 0 4px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.reveal {
		margin-top: 8px;
	}
	.body,
	.note {
		margin: 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
	}
	.note {
		margin-top: 10px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}
	.stat-tile {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.num {
		margin: 0;
		font-size: var(--type-display-size);
		font-weight: 700;
		line-height: var(--type-display-leading);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.num.tag {
		color: var(--primary);
	}
	.label {
		margin: 0;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
		overflow-wrap: anywhere;
	}
	.post {
		display: flex;
		flex-direction: column;
	}
	.post .title {
		margin-bottom: 2px;
	}
	.boosted {
		margin: 0 0 8px;
		font-size: var(--type-small-size);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}
	.link {
		font-size: var(--type-body-size);
		color: var(--primary);
		text-decoration: none;
	}
	.link:hover {
		text-decoration: underline;
	}
	.link:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
