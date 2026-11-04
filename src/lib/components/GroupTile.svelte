<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import {
		resolveGroupAcct,
		getMembership,
		joinGroup,
		leaveGroup,
		type GroupSuggestion
	} from '$lib/api/groups';
	import { auth } from '$lib/stores/auth';
	import { rememberGroup, forgetGroup } from '$lib/stores/groups';
	import { sanitizeHtml } from '$lib/sanitize';
	import { groupCoverGradient } from '$lib/colors';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * One Group tile in the Discover grid, following the 2013 reference
	 * structure:
	 *
	 *   [ rounded cover image ]
	 *   name            (dark text in the body: never overlaid on the image)
	 *   N members   N posts
	 *   [avatar]                  View | Join
	 *
	 * Data is honest and best-effort:
	 * - Listing data (cover, counts, avatar) renders immediately.
	 * - The account is resolved through the home server lazily when the tile
	 *   scrolls into view: the account id is what View/Join need.
	 * - Counts that are unknown (or the `0` that `actorToAccount` sets on the
	 *   WebFinger path) are omitted rather than shown as a misleading `0`.
	 * - When the account cannot be resolved the tile degrades quietly: it
	 *   keeps the generated cover + name (no red error line per tile).
	 */
	let {
		suggestion,
		account = null,
		joined: joinedProp = undefined,
		prefetchMembership = false,
		onview
	}: {
		suggestion: GroupSuggestion;
		/** A pre-resolved account (the search result); skips the lazy resolve. */
		account?: Entity.Account | null;
		/**
		 * Known join state from the parent (e.g. "My groups", where membership
		 * is the definition of the list). When set, the tile never issues its
		 * own `getRelationship` request: a grid of N groups would otherwise
		 * cost N requests. Absent = fetch it, as the Discover grid does.
		 */
		joined?: boolean;
		/** Fetch join state on hydrate (the searched result, not suggestions). */
		prefetchMembership?: boolean;
		onview: (account: Entity.Account) => void;
	} = $props();

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let resolved = $state<Entity.Account | null>(null);
	let joinedState = $state<boolean | null>(null);
	/** Locally known state wins; the prop covers what the tile never fetched. */
	const joined = $derived(joinedState ?? joinedProp ?? false);
	let resolving = $state(false);
	let toggling = $state(false);
	let actionError = $state<string | null>(null);
	// Plain guard: join state is fetched at most once per tile.
	let membershipChecked = false;

	const group = $derived(resolved ?? account);

	/** First genuinely-known (> 0) count; `0`/undefined mean "unknown". */
	function firstPositive(...values: Array<number | undefined>): number | null {
		for (const value of values) {
			if (typeof value === 'number' && value > 0) return value;
		}
		return null;
	}

	const displayName = $derived(
		sanitizeHtml(group?.display_name || group?.username || suggestion.name || suggestion.acct)
	);
	const acct = $derived(group?.acct ?? suggestion.acct);
	const cover = $derived(group?.header || suggestion.header || '');
	const avatar = $derived(group?.avatar || suggestion.avatar || '');
	const memberCount = $derived(firstPositive(group?.followers_count, suggestion.followers_count));
	const postCount = $derived(firstPositive(group?.statuses_count, suggestion.statuses_count));

	/**
	 * Cover: a real header/banner when the account has one, otherwise a
	 * deterministic gradient derived from the group name (see `$lib/colors`).
	 * The seed is the suggestion name: stable across SSR/hydration: so the
	 * gradient never changes when the lazily-resolved account arrives.
	 */
	const coverStyle = $derived(
		cover
			? `background-image:url(${JSON.stringify(cover)});`
			: `background-image:${groupCoverGradient(suggestion.name || suggestion.acct)};`
	);

	const memberLabel = $derived(
		memberCount !== null
			? $t(
					memberCount === 1 ? I18nTags.groups.member_one : I18nTags.groups.member_many,
					{ count: memberCount }
				)
			: null
	);
	const postLabel = $derived(
		postCount !== null ? $t(I18nTags.groups.posts_count, { count: postCount }) : null
	);
	const hasStats = $derived(memberLabel !== null || postLabel !== null);

	/** Fetch join state once (the searched result, not the plain suggestions). */
	async function fetchMembership(accountId: string): Promise<void> {
		if (!prefetchMembership || !isAuthenticated || !accountId || membershipChecked) return;
		if (typeof joinedProp === 'boolean') return; // caller already knows
		membershipChecked = true;
		try {
			joinedState = (await getMembership(accountId)).following;
		} catch {
			membershipChecked = false; // unknown, the button can still try
		}
	}

	async function hydrate(): Promise<void> {
		if (resolving) return;
		const current = group;
		if (current) {
			void fetchMembership(current.id);
			return;
		}
		resolving = true;
		actionError = null;
		try {
			const resolvedAccount = await resolveGroupAcct(suggestion.acct);
			resolved = resolvedAccount;
			void fetchMembership(resolvedAccount.id);
		} catch (err: unknown) {
			// Quiet degradation: keep the generated cover + name, log the cause
			// for debugging. A per-tile error line confused users (it never said
			// *what* failed), so it is deliberately not rendered.
			console.warn(`[groups] could not resolve ${suggestion.acct}`, err);
		} finally {
			resolving = false;
		}
	}

	/**
	 * Resolve the account only once the tile is near the viewport, so a grid
	 * of suggestions does not fire a request per tile on page load.
	 */
	function lazyHydrate(node: HTMLElement): { destroy: () => void } {
		if (!browser) return { destroy: () => {} };
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					observer.disconnect();
					void hydrate();
				}
			},
			{ rootMargin: '240px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	async function toggleJoin(): Promise<void> {
		if (toggling) return;
		if (!group) await hydrate();
		const target = group;
		if (!target) return;
		toggling = true;
		actionError = null;
		try {
			const relationship = joined ? await leaveGroup(target.id) : await joinGroup(target.id);
			joinedState = relationship.following;
			// Keep the `/groups` menubar tabs in sync (a locked group that
			// answers `requested` is not a membership yet, so it is not shown).
			if (relationship.following) rememberGroup(target);
			else forgetGroup(target.id);
		} catch (err: unknown) {
			actionError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			toggling = false;
		}
	}

	function view(): void {
		if (group) {
			onview(group);
			return;
		}
		void hydrate().then(() => {
			if (group) onview(group);
		});
	}
</script>

<article class="group-tile card-surface card-surface--interactive" use:lazyHydrate>
	<div class="tile-cover" style={coverStyle}></div>
	<div class="tile-body">
		<span class="tile-name" title={group?.display_name || suggestion.name || acct}>
			{@html displayName}
		</span>
		<div class="tile-stats">
			{#if memberLabel}
				<span>{memberLabel}</span>
			{/if}
			{#if postLabel}
				<span>{postLabel}</span>
			{/if}
			{#if !hasStats}
				<span>{$t(I18nTags.groups.public_label)}</span>
			{/if}
		</div>
		<div class="tile-foot">
			{#if avatar}
				<img class="tile-avatar" src={avatar} alt="" loading="lazy" />
			{/if}
			{#if actionError}
				<span class="tile-error" title={actionError}>{actionError}</span>
			{/if}
			<div class="tile-actions">
				<button class="tile-view" type="button" onclick={view} disabled={resolving}>
					{$t(I18nTags.groups.view_group)}
				</button>
				<button
					class="tile-join"
					type="button"
					disabled={toggling || resolving}
					onclick={() => void toggleJoin()}
				>
					{toggling
						? $t(I18nTags.groups.working)
						: joined
							? `${$t(I18nTags.groups.joined)} ✓`
							: $t(I18nTags.groups.join_btn)}
				</button>
			</div>
		</div>
	</div>
</article>

<style>
	.group-tile {
		/* Chrome (border, 2px corner, card fill, rest/hover shadow) comes from
		   `.card-surface` / `.card-surface--interactive` in theme.css. */
		overflow: hidden;
	}

	/* Image on top in a rounded rect (clipped by the card). No text overlay. */
	.tile-cover {
		height: 140px;
		background-color: var(--track);
		background-size: cover;
		background-position: center;
	}

	/* Plain body below the image: name, stats, then avatar + actions. */
	.tile-body {
		padding: 12px 12px 14px;
	}
	.tile-name {
		display: block;
		font-size: var(--type-title-size);
		font-weight: 600;
		line-height: var(--type-title-leading);
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tile-stats {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		margin-top: 4px;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}

	.tile-foot {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 12px;
		min-height: 28px;
	}
	.tile-avatar {
		width: 28px;
		height: 28px;
		border-radius: 4px;
		object-fit: cover;
		flex-shrink: 0;
		background: var(--track);
	}
	.tile-error {
		min-width: 0;
		font-size: var(--type-meta-size);
		color: var(--error);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tile-actions {
		display: flex;
		gap: 6px;
		margin-left: auto;
		flex-shrink: 0;
	}
	.tile-view,
	.tile-join {
		border-radius: 2px;
		font-family: var(--font-family);
		font-size: var(--type-small-size);
		font-weight: 400;
		cursor: pointer;
	}
	.tile-view {
		padding: 4px 12px;
		border: 1px solid var(--border-color);
		background: var(--dialog-bg);
		color: var(--text);
	}
	.tile-view:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.tile-join {
		padding: 4px 16px;
		border: none;
		/* The Groups area's local primary action: same family as
		   the Waffle's Groups item, white label in both themes. */
		background: var(--area-groups);
		color: var(--area-on-fill);
	}
	.tile-join:hover {
		background: color-mix(in srgb, var(--area-groups) 88%, #000);
	}
	.tile-view:disabled,
	.tile-join:disabled {
		opacity: 0.6;
		cursor: default;
	}
</style>
