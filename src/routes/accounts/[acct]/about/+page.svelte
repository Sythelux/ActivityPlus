<script lang="ts">
	import { sanitizeHtml } from '$lib/sanitize';
	import { keyoxideProfileUrl } from '$lib/api/identity';
	import { settings } from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveIdentityProviders } from '$lib/config';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';
	import ProfileAboutCard from '$lib/components/ProfileAboutCard.svelte';
	import ProfilePeopleGrid from '$lib/components/ProfilePeopleGrid.svelte';

	/**
	 * Profile → About tab. A two-column card grid with coloured top borders,
	 * as in docs/research/reference-2013-2013-profile.md §4. Only cards the
	 * Fediverse can actually fill are rendered: People (following/followers), Story
	 * (bio `note`), Basic information (`created_at`, `bot`, `locked`) and
	 * Links (`fields`).
	 */
	const profile = getProfileState();

	const account = $derived(profile.account);
	const followingHref = $derived(`/accounts/${encodeURIComponent(account?.acct ?? '')}/following`);
	const followersHref = $derived(`/accounts/${encodeURIComponent(account?.acct ?? '')}/followers`);
	const note = $derived(account ? sanitizeHtml(account.note) : '');
	const fields = $derived(account?.fields ?? []);

	$effect(() => {
		// Re-run when the profile changes (route param reuse) and load once.
		void profile.account?.id;
		profile.ensurePeople();
	});
	const hasStory = $derived(Boolean(account?.note?.trim()));
	const keyoxideUrl = $derived(
		account
			? keyoxideProfileUrl(
					effectiveIdentityProviders($settings.identityProviders, $adminConfig.identityProviders),
					account.fields
				)
			: null
	);
	const accountType = $derived(
		account?.bot ? $t(I18nTags.profile.account_type_bot) : $t(I18nTags.profile.account_type_person)
	);

	function formatJoinDate(iso: string): string {
		return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
			new Date(iso)
		);
	}
</script>

<main class="profile-about">
	<div class="about-grid">
		<ProfileAboutCard title={$t(I18nTags.profile.about_people)} accent="var(--secondary)">
			<div class="people-cards">
				<ProfilePeopleGrid
					title={$t(I18nTags.profile.following)}
					accounts={profile.following}
					count={account?.following_count ?? 0}
					href={followingHref}
				/>
				<ProfilePeopleGrid
					title={$t(I18nTags.profile.followers)}
					accounts={profile.followers}
					count={account?.followers_count ?? 0}
					href={followersHref}
				/>
			</div>
		</ProfileAboutCard>

		<ProfileAboutCard title={$t(I18nTags.profile.about_story)} accent="var(--brand-mark)">
			{#if hasStory}
				<div class="story">{@html note}</div>
			{:else}
				<p class="empty">-</p>
			{/if}
		</ProfileAboutCard>

		<ProfileAboutCard
			title={$t(I18nTags.profile.about_basic_information)}
			accent="var(--success)"
		>
			<dl class="facts">
				<div class="fact">
					<dt>{$t(I18nTags.profile.joined)}</dt>
					<dd>{account?.created_at ? formatJoinDate(account.created_at) : '-'}</dd>
				</div>
				<div class="fact">
					<dt>{$t(I18nTags.profile.about_account_type)}</dt>
					<dd>{accountType}</dd>
				</div>
				<div class="fact">
					<dt>{$t(I18nTags.profile.about_locked)}</dt>
					<dd>{account?.locked ? '✓' : '-'}</dd>
				</div>
			</dl>
		</ProfileAboutCard>

		<ProfileAboutCard title={$t(I18nTags.profile.about_links)} accent="var(--accent-purple)">
			{#if fields.length > 0}
				<dl class="facts">
					{#each fields as field, i (`${i}-${field.name}`)}
						<div class="fact">
							<dt>{field.name}</dt>
							<dd>{@html sanitizeHtml(field.value)}</dd>
						</div>
					{/each}
				</dl>
			{:else}
				<p class="empty">-</p>
			{/if}
			{#if keyoxideUrl}
				<a class="keyoxide" href={keyoxideUrl} target="_blank" rel="noopener noreferrer">
					<span class="material-symbols-outlined">verified_user</span>
					{$t(I18nTags.profile.verify_identity)}
				</a>
			{/if}
		</ProfileAboutCard>
	</div>
</main>

<style>
	.profile-about {
		margin-top: 20px;
	}
	.about-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
		gap: 16px;
		align-items: start;
	}
	.people-cards {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.story {
		font-size: 14px;
		line-height: 1.5;
		color: var(--text);
	}
	.story :global(a),
	.facts :global(a) {
		color: var(--secondary);
	}
	.facts {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.fact {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.fact dt {
		font-weight: 600;
		color: var(--text);
		min-width: 96px;
	}
	.fact dd {
		margin: 0;
		color: var(--secondary-text);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.empty {
		margin: 0;
		color: var(--secondary-text);
	}
	.keyoxide {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 10px;
		font-size: 13px;
	}
	.keyoxide .material-symbols-outlined {
		font-size: 18px;
	}
</style>
