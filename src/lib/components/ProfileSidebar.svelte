<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { getFamiliarFollowers } from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';
	import ProfilePeopleGrid from '$lib/components/ProfilePeopleGrid.svelte';

	/**
	 * Right-hand sidebar for the profile Posts tab: the following / followers /
	 * "Following together" grids and, for the owner, the "Complete your profile"
	 * stepper. The profile's people subsets are loaded lazily here (and on the
	 * About tab) rather than on every profile load.
	 */
	const profile = getProfileState();

	$effect(() => {
		// Re-run when the profile changes (route param reuse) and load once.
		void profile.account?.id;
		profile.ensurePeople();
	});

	const followingHref = $derived(`/accounts/${encodeURIComponent(profile.account?.acct ?? '')}/following`);
	const followersHref = $derived(`/accounts/${encodeURIComponent(profile.account?.acct ?? '')}/followers`);

	// "Following together" = people the viewer follows who also follow this
	// profile, straight from Mastodon's familiar_followers endpoint (one small
	// request, correct overlap, not an intersection of two capped lists).
	let familiar = $state<Entity.Account[]>([]);
	$effect(() => {
		const pid = profile.account?.id ?? '';
		if (!browser || !pid) {
			familiar = [];
			return;
		}
		let cancelled = false;
		getFamiliarFollowers(pid)
			.catch(() => [] as Entity.Account[])
			.then((list) => {
				if (!cancelled) familiar = list;
			});
		return () => {
			cancelled = true;
		};
	});

	const hasAvatar = $derived(
		Boolean(profile.account?.avatar) && !/missing\.(png|gif)/i.test(profile.account?.avatar ?? '')
	);
	const hasCover = $derived(
		Boolean(profile.account?.header) && !/missing\.(png|gif)/i.test(profile.account?.header ?? '')
	);
	const hasStory = $derived(Boolean(profile.account?.note?.trim()));
	const hasLinks = $derived((profile.account?.fields?.length ?? 0) > 0);

	interface Step {
		title: string;
		sub: string;
		done: boolean;
		action?: 'avatar' | 'cover';
		href?: string;
	}

	const aboutHref = $derived(`/accounts/${encodeURIComponent(profile.account?.acct ?? '')}/about`);

	const steps = $derived<Step[]>([
		{
			title: $t(I18nTags.profile.complete_step_avatar),
			sub: $t(I18nTags.profile.complete_step_avatar_sub),
			done: hasAvatar,
			action: 'avatar'
		},
		{
			title: $t(I18nTags.profile.complete_step_cover),
			sub: $t(I18nTags.profile.complete_step_cover_sub),
			done: hasCover,
			action: 'cover'
		},
		{
			title: $t(I18nTags.profile.complete_step_story),
			sub: $t(I18nTags.profile.complete_step_story_sub),
			done: hasStory,
			href: aboutHref
		},
		{
			title: $t(I18nTags.profile.complete_step_links),
			sub: $t(I18nTags.profile.complete_step_links_sub),
			done: hasLinks,
			href: aboutHref
		}
	]);

	const doneCount = $derived(steps.filter((s) => s.done).length);
	const percent = $derived(Math.round((doneCount / steps.length) * 100));
	const complete = $derived(doneCount === steps.length);

	let index = $state(0);
	const step = $derived(steps[Math.min(index, steps.length - 1)]);

	function prev(): void {
		index = (index - 1 + steps.length) % steps.length;
	}
	function next(): void {
		index = (index + 1) % steps.length;
	}
	function onStepAction(): void {
		if (step.action) profile.openPhotoPicker(step.action);
	}
</script>

<aside class="profile-sidebar">
	<!-- Facepile lives in the cover banner (+layout.svelte); these grids are the
	     fallback list view. Both lead to /accounts/{acct}/following and
	     /accounts/{acct}/followers (the facepile's own "View all" target). -->
	<section class="side-card card-surface">
		<ProfilePeopleGrid
			title={$t(I18nTags.profile.following)}
			accounts={profile.following}
			count={profile.account?.following_count ?? 0}
			href={followingHref}
		/>
	</section>

	<section class="side-card card-surface">
		<ProfilePeopleGrid
			title={$t(I18nTags.profile.followers)}
			accounts={profile.followers}
			count={profile.account?.followers_count ?? 0}
			href={followersHref}
		/>
	</section>

	{#if familiar.length > 0}
		<section class="side-card card-surface">
			<ProfilePeopleGrid
				title={$t(I18nTags.profile.following_together)}
				accounts={familiar}
				count={familiar.length}
			/>
		</section>
	{/if}

	{#if profile.isCurrentUser && !complete}
		<section class="side-card complete-card card-surface">
			<h3 class="complete-title">{$t(I18nTags.profile.complete_profile)}</h3>
			<p class="complete-percent">{$t(I18nTags.profile.complete_percent, { percent })}</p>
			<div class="complete-body">
				<button class="pager" type="button" aria-label={$t(I18nTags.profile.complete_prev)} onclick={prev}>
					<span class="material-symbols-outlined">chevron_left</span>
				</button>
				<div class="step">
					<span class="step-title">{step.title}</span>
					<span class="step-sub">{step.sub}</span>
					{#if step.href}
						<a class="step-btn primary-theme-bg-color" href={step.href}>{$t(I18nTags.profile.complete_go_about)}</a>
					{:else}
						<button class="step-btn primary-theme-bg-color" type="button" onclick={onStepAction}>
							{$t(I18nTags.profile.complete_upload_photo)}
						</button>
					{/if}
				</div>
				<button class="pager" type="button" aria-label={$t(I18nTags.profile.complete_next)} onclick={next}>
					<span class="material-symbols-outlined">chevron_right</span>
				</button>
			</div>
		</section>
	{/if}
</aside>

<style>
	.profile-sidebar {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	/* `.card-surface` owns hairline/radius/fill/rest shadow. */
	.side-card {
		padding: 14px 16px;
	}
	.complete-title {
		margin: 0 0 2px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.complete-percent {
		margin: 0 0 12px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.complete-body {
		display: flex;
		align-items: stretch;
		gap: 6px;
	}
	.pager {
		border: none;
		background: none;
		color: var(--secondary-text);
		cursor: pointer;
		display: flex;
		align-items: center;
		padding: 0 2px;
	}
	.pager:hover {
		color: var(--primary);
	}
	.step {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.step-title {
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.step-sub {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.step-btn {
		align-self: flex-start;
		margin-top: 8px;
		border: none;
		border-radius: 4px;
		padding: 7px 14px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
		text-decoration: none;
		/* Direct text node on a primary background, needs its own colour. */
		color: var(--alternate-text, #fff);
	}
	.step-btn:hover {
		text-decoration: none;
		opacity: 0.94;
	}
</style>
