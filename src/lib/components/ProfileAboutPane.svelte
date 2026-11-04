<script lang="ts">
	import { sanitizeHtml } from '$lib/sanitize';
	import { keyoxideProfileUrl } from '$lib/api/identity';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveIdentityProviders } from '$lib/config';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';
	import ProfileAboutCard from '$lib/components/ProfileAboutCard.svelte';
	import ProfilePeopleGrid from '$lib/components/ProfilePeopleGrid.svelte';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import { STATUS_CARD_MAX_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { profileCanonicalUrl, profileTabTitle } from '$lib/profile/head';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { findKeyoxideId } from '$lib/api/identity';
	import {
		contactClaims,
		fetchKeyoxideProfile,
		normalizeKeyoxideProfile,
		type KeyoxideIdentity
	} from '$lib/api/keyoxide';
	import {
		getAccountEndorsements,
		getAccountExtras,
		getAccountFeaturedTags,
		type AccountExtras,
		type AccountFeaturedTag
	} from '$lib/api/accountExtras';
	import { getFromNowTime } from '$lib/formatter';

	/**
	 * Profile → About pane. Cards with coloured top borders, packed by the
	 * shared newspaper packer (`MasonryGrid`), as in
	 * docs/research/reference-2013-2013-profile.md §4. The column count follows the
	 * same setting as the home timeline (single-line mode = one column, otherwise
	 * the user's ceiling), capped at three here because About cards stop being
	 * readable long before the lake's width. Only cards the
	 * Fediverse can actually fill are rendered: People (following/followers), Story
	 * (bio `note`), Basic information (`created_at`, `bot`, `locked`) and
	 * Links (`fields`).
	 *
	 * Issue #68 adds what the Fediverse can fill beyond that: account fields
	 * megalodon drops (last active, roles, memorial), featured hashtags
	 * (Interests), endorsements (Recommends), per-link verification, a moved
	 * notice, and a Keyoxide profile when the account links one. New cards
	 * are hidden when there is nothing to show.
	 *
	 * It reads the account from the profile context, so the same pane renders
	 * on the profile base (`/accounts/<acct>`) and on its `/about` alias.
	 */
	const profile = getProfileState();

	const account = $derived(profile.account);
	// One title for both URLs (issue #119): this pane renders on the base and on
	// the `/about` alias, so it owns the title tag, and the alias points its
	// canonical at the base.
	const titleName = $derived(account?.display_name || account?.username);
	const canonicalHref = $derived(
		account ? profileCanonicalUrl(page.url.origin, account.acct) : null
	);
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
	// --- Extras the REST entity doesn't carry (issue #68) ---
	let extras = $state<AccountExtras | null>(null);
	let interests = $state<AccountFeaturedTag[]>([]);
	let recommends = $state<Entity.Account[]>([]);
	$effect(() => {
		const id = account?.id;
		extras = null;
		interests = [];
		recommends = [];
		if (!id) return;
		let stale = false;
		void getAccountExtras(id).then((x) => !stale && (extras = x));
		void getAccountFeaturedTags(id).then((x) => !stale && (interests = x));
		void getAccountEndorsements(id).then((x) => !stale && (recommends = x));
		return () => {
			stale = true;
		};
	});

	// --- Keyoxide (issue #68): only when the account itself links a profile ---
	// First a fast unverified pass (claims shown as unchecked), then the
	// verified pass, which may take seconds and is only trusted when a
	// verified claim points back at this account.
	let keyoxide = $state<KeyoxideIdentity | null>(null);
	let keyoxideChecking = $state(false);
	$effect(() => {
		keyoxide = null;
		keyoxideChecking = false;
		const instance = effectiveIdentityProviders($settings.identityProviders, $adminConfig.identityProviders)[0];
		const id = account ? findKeyoxideId(account.fields) : null;
		const url = account?.url;
		if (!instance || !id || !url) return;
		let stale = false;
		keyoxideChecking = true;
		void fetchKeyoxideProfile(instance, id, { verify: false }).then((raw) => {
			if (stale || !raw || !keyoxideChecking) return;
			keyoxide = normalizeKeyoxideProfile(raw, url, false);
		});
		void fetchKeyoxideProfile(instance, id, { verify: true }).then((raw) => {
			if (stale) return;
			keyoxideChecking = false;
			keyoxide = raw ? normalizeKeyoxideProfile(raw, url, true) : null;
		});
		return () => {
			stale = true;
		};
	});
	const contacts = $derived(keyoxide ? contactClaims(keyoxide) : []);
	const otherIdentities = $derived(
		keyoxide ? keyoxide.claims.filter((c) => c.serviceId !== 'matrix' && c.serviceId !== 'xmpp') : []
	);
	const realName = $derived(
		keyoxide?.name && keyoxide.name !== (account?.display_name || account?.username) ? keyoxide.name : null
	);
	const storyFallback = $derived(!hasStory && !keyoxideChecking ? keyoxide?.description : null);

	const badges = $derived(
		[
			account?.group && $t(I18nTags.profile.badge_group),
			account?.discoverable && $t(I18nTags.profile.badge_discoverable),
			account?.noindex && $t(I18nTags.profile.badge_noindex),
			extras?.memorial && $t(I18nTags.profile.badge_memorial)
		].filter((b): b is string => Boolean(b))
	);
	const roles = $derived((extras?.roles ?? []).map((r) => r.name).filter(Boolean));

	// The About pane is packed by the shared newspaper packer, which reloads
	// its items when this count changes. Four cards always render (People,
	// Story, Basic information, Links); the other three appear only when the
	// account fills them (Interests, Verified identities, Contact), so the
	// count has to follow those conditions too.
	const ABOUT_UNCONDITIONAL_CARDS = 4;
	const hasInterests = $derived(interests.length > 0);
	const hasVerifiedIdentities = $derived(otherIdentities.length > 0);
	const hasContact = $derived(Boolean(keyoxide && (keyoxide.email || contacts.length > 0)));
	const aboutCardCount = $derived(
		ABOUT_UNCONDITIONAL_CARDS +
			(hasInterests ? 1 : 0) +
			(hasVerifiedIdentities ? 1 : 0) +
			(hasContact ? 1 : 0)
	);

	// Column ceiling (issue #105), the home timeline's rule: single-line mode is
	// always one column, multi-line mode honours the user's ceiling, and About
	// caps it at three. Auto (`MAX_COLUMNS_AUTO`) is no ceiling of its own.
	const ABOUT_MAX_COLUMNS = 3;
	const aboutMaxColumns = $derived(
		$settings.multiLineMode
			? Math.min(
					ABOUT_MAX_COLUMNS,
					columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode)
				)
			: 1
	);
	// One column is a reading measure, not a full-bleed card: the pane caps and
	// centres it exactly like the timeline's single column, so it never runs to
	// the content edge. Multi-column keeps the pane aligned with the cover.
	const aboutSingleColumn = $derived(aboutMaxColumns === 1);

	function formatDay(iso: string): string {
		return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso));
	}

	const accountType = $derived(
		account?.bot ? $t(I18nTags.profile.account_type_bot) : $t(I18nTags.profile.account_type_person)
	);

	function formatJoinDate(iso: string): string {
		return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
			new Date(iso)
		);
	}
</script>

<svelte:head>
	<title>{profileTabTitle(titleName, $t(I18nTags.profile.about))}</title>
	{#if canonicalHref}
		<link rel="canonical" href={canonicalHref} />
	{/if}
</svelte:head>

<div
	class="profile-about"
	class:single-column={aboutSingleColumn}
	style:max-width={aboutSingleColumn ? `${STATUS_CARD_MAX_WIDTH}px` : undefined}
>
	{#if account?.moved}
		<div class="moved">
			<Notice tone="warning">
				{$t(I18nTags.profile.moved_notice, { acct: `@${account.moved.acct}` })}
				{#snippet action()}
					<a href={`/accounts/${encodeURIComponent(account.moved?.acct ?? '')}`}>{$t(I18nTags.profile.moved_go)}</a>
				{/snippet}
			</Notice>
		</div>
	{/if}
	<MasonryGrid
		itemCount={aboutCardCount}
		minColumnWidth={320}
		maxColumns={aboutMaxColumns}
		gutter={TIMELINE_WATER_FALL_GUTTER}
	>
		<div class="masonry-item">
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
					{#if recommends.length > 0}
						<ProfilePeopleGrid
							title={$t(I18nTags.profile.about_recommends)}
							accounts={recommends}
							count={recommends.length}
						/>
					{/if}
				</div>
			</ProfileAboutCard>
		</div>

		<div class="masonry-item">
			<ProfileAboutCard title={$t(I18nTags.profile.about_story)} accent="var(--brand-mark)">
				{#if hasStory}
					<div class="story">{@html note}</div>
				{:else if storyFallback}
					<p class="story">{storyFallback}</p>
				{:else}
					<p class="empty">-</p>
				{/if}
			</ProfileAboutCard>
		</div>

		{#if hasInterests}
			<div class="masonry-item">
				<ProfileAboutCard title={$t(I18nTags.profile.about_interests)} accent="var(--warning)">
					<ul class="interests">
						{#each interests as tag (tag.name)}
							<li><a href={`/tags/${encodeURIComponent(tag.name)}`}>#{tag.name}</a></li>
						{/each}
					</ul>
				</ProfileAboutCard>
			</div>
		{/if}

		<div class="masonry-item">
			<ProfileAboutCard
				title={$t(I18nTags.profile.about_basic_information)}
				accent="var(--success)"
			>
				<dl class="facts">
					{#if realName}
						<div class="fact">
							<dt>{$t(I18nTags.profile.about_name)}</dt>
							<dd>{realName}</dd>
						</div>
					{/if}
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
					{#if extras?.last_status_at}
						<div class="fact">
							<dt>{$t(I18nTags.profile.about_last_active)}</dt>
							<dd>{getFromNowTime(extras.last_status_at)}</dd>
						</div>
					{/if}
					{#if roles.length > 0}
						<div class="fact">
							<dt>{$t(I18nTags.profile.about_roles)}</dt>
							<dd>{roles.join(', ')}</dd>
						</div>
					{/if}
					{#if badges.length > 0}
						<div class="fact">
							<dt>{$t(I18nTags.profile.about_flags)}</dt>
							<dd class="badges">
								{#each badges as badge (badge)}<span class="badge">{badge}</span>{/each}
							</dd>
						</div>
					{/if}
				</dl>
			</ProfileAboutCard>
		</div>

		<div class="masonry-item">
			<ProfileAboutCard title={$t(I18nTags.profile.about_links)} accent="var(--accent-purple)">
				{#if fields.length > 0}
					<dl class="facts">
						{#each fields as field, i (`${i}-${field.name}`)}
							<div class="fact">
								<dt>{field.name}</dt>
								<dd>
									{@html sanitizeHtml(field.value)}
									{#if field.verified_at}
										<span
											class="material-symbols-outlined link-verified"
											title={$t(I18nTags.profile.link_verified, { date: formatDay(field.verified_at) })}
											aria-label={$t(I18nTags.profile.link_verified, { date: formatDay(field.verified_at) })}
										>verified</span>
									{/if}
								</dd>
							</div>
						{/each}
					</dl>
				{:else}
					<p class="empty">-</p>
				{/if}
				{#if keyoxideUrl && otherIdentities.length === 0}
					<a class="keyoxide" href={keyoxideUrl} target="_blank" rel="noopener noreferrer">
						<span class="material-symbols-outlined">verified_user</span>
						{$t(I18nTags.profile.verify_identity)}
					</a>
				{/if}
			</ProfileAboutCard>
		</div>

		{#if hasVerifiedIdentities}
			<div class="masonry-item">
				<ProfileAboutCard title={$t(I18nTags.profile.about_verified_identities)} accent="var(--accent-purple)">
					<ul class="identities" aria-busy={keyoxideChecking}>
						{#each otherIdentities as claim (claim.uri)}
							<li>
								<span class="service">{claim.serviceName}</span>
								<a href={claim.uri.startsWith('http') ? claim.uri : undefined} target="_blank" rel="noopener noreferrer me">{claim.display}</a>
								<span
									class="material-symbols-outlined claim-state"
									class:ok={claim.verified}
									title={keyoxideChecking
										? $t(I18nTags.profile.keyoxide_checking)
										: $t(claim.verified ? I18nTags.profile.keyoxide_verified : I18nTags.profile.keyoxide_unverified)}
								>{keyoxideChecking ? 'pending' : claim.verified ? 'verified' : 'help'}</span>
							</li>
						{/each}
					</ul>
					{#if keyoxideUrl}
						<a class="keyoxide" href={keyoxideUrl} target="_blank" rel="noopener noreferrer">
							<span class="material-symbols-outlined">verified_user</span>
							{$t(I18nTags.profile.verify_identity)}
						</a>
					{/if}
				</ProfileAboutCard>
			</div>
		{/if}

		{#if hasContact}
			<div class="masonry-item">
				<ProfileAboutCard title={$t(I18nTags.profile.about_contact)} accent="var(--accent-orange)">
					<dl class="facts">
						{#if keyoxide?.email}
							<div class="fact">
								<dt>{$t(I18nTags.profile.contact_email)}</dt>
								<dd><a href={`mailto:${keyoxide.email}`}>{keyoxide.email}</a></dd>
							</div>
						{/if}
						{#each contacts as claim (claim.uri)}
							<div class="fact">
								<dt>{claim.serviceName}</dt>
								<dd>{claim.display}</dd>
							</div>
						{/each}
					</dl>
				</ProfileAboutCard>
			</div>
		{/if}
	</MasonryGrid>
</div>

<style>
	.profile-about {
		margin-top: 20px;
	}
	/*
	 * The pane owns the measure (not a card): cards sit in the same gutter as the
	 * profile cover at every column count, and one column is a centred reading
	 * measure (530px) instead of a card stretched to the content edge.
	 */
	.profile-about.single-column {
		margin-inline: auto;
	}
	.people-cards {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.story {
		font-size: var(--type-button-size);
		line-height: 1.4;
		color: var(--text);
		/* Running copy, so it takes the prose measure (issue #133)… */
		max-inline-size: var(--measure-prose);
		/* Bios carry unbroken tokens (hashes, OpenPGP fingerprints, long
		 * URLs); without this they run out of the card. */
		overflow-wrap: anywhere;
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
		font-weight: 400;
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
	.moved {
		margin-bottom: 16px;
	}
	.link-verified {
		font-size: var(--icon-inline);
		vertical-align: -3px;
		color: var(--success);
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.badge {
		padding: 1px 8px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		font-size: var(--type-small-size);
	}
	.interests,
	.identities {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.interests {
		flex-direction: row;
		flex-wrap: wrap;
		gap: 6px 12px;
	}
	.interests a,
	.identities a {
		color: var(--secondary);
	}
	.identities li {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.service {
		min-width: 96px;
		font-weight: 400;
		color: var(--text);
	}
	.identities a {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.claim-state {
		margin-left: auto;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.claim-state.ok {
		color: var(--success);
	}
	.keyoxide {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 10px;
		font-size: var(--type-body-size);
	}
	.keyoxide .material-symbols-outlined {
		font-size: var(--icon-nav);
	}
</style>
