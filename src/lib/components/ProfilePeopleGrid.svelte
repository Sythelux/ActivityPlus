<script lang="ts">
	import type { Entity } from 'megalodon';
	import { sanitizeHtml } from '$lib/sanitize';
	import { groupCoverGradient } from '$lib/colors';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The profile's "Following" / "Followers" (or "Following together") subset
	 * (2013 layout), as a facepile rather than a plain count: design settled
	 * in chat, not research/reference-2013-2013-profile.md's own frames.
	 *
	 * Below `FACE_CAP` known (really resolved) accounts: each gets its own
	 * named, spaced tile, and any gap between what we know and the server's
	 * own `count` becomes an overlapping gradient cluster tacked on the end,
	 * same disc size as a real avatar, color is the only thing that marks it
	 * as "unknown", and hovering it fans the discs apart. Once `count` is
	 * large and the server has handed us `FACE_CAP` or more real accounts, the
	 * named row would get cluttered, so everything (real avatars included)
	 * collapses into ONE unnamed pile: real faces first, gradient filling
	 * whatever is left up to `PILE_CAP`, and still fans out on hover.
	 *
	 * `href`, when given, is the facepile's "View all" target
	 * (`/accounts/<acct>/following` or `/followers`).
	 *
	 * Terminology (STYLE_GUIDE): use followers, following or mutuals here,
	 * never the retired metaphor.
	 */
	let {
		title,
		accounts,
		count,
		href
	}: {
		title: string;
		accounts: Entity.Account[];
		count: number;
		href?: string;
	} = $props();

	/** Named tiles stop growing here; past it, everything piles instead. */
	const FACE_CAP = 5;
	/** Total discs shown once piled (real first, gradient filling the rest). */
	const PILE_CAP = 6;

	const faces = $derived(accounts.slice(0, FACE_CAP));
	const piled = $derived(faces.length >= FACE_CAP);
	/** Piled mode takes up to PILE_CAP real faces, not just FACE_CAP's, no
	 *  reason to spend a gradient disc on an account we already have a real
	 *  avatar for. */
	const pileFaces = $derived(accounts.slice(0, PILE_CAP));

	/** Named mode: gradient discs standing in for the gap up to FACE_CAP slots. */
	const namedUnknownCount = $derived(Math.max(0, Math.min(FACE_CAP - faces.length, count - faces.length)));
	/** Piled mode: gradient discs filling out to PILE_CAP once real faces run short. */
	const piledUnknownCount = $derived(
		Math.max(0, Math.min(PILE_CAP - pileFaces.length, count - pileFaces.length))
	);

	function placeholderGradient(seed: number): string {
		return groupCoverGradient(`${href ?? title}#${seed}`);
	}
</script>

<section class="people">
	<h3 class="people-title">
		{title} <span class="people-count">({count})</span>
		{#if href && count > 0}
			<a class="people-view-all" {href}>{$t(I18nTags.profile.view_all)}</a>
		{/if}
	</h3>
	{#if count === 0}
		<p class="people-empty">-</p>
	{:else if piled}
		<div class="cluster">
			{#each pileFaces as face (face.id)}
				<span class="disc"><img src={face.avatar} alt="" loading="lazy" /></span>
			{/each}
			{#each { length: piledUnknownCount } as _, i (i)}
				<span class="disc placeholder" style="background-image: {placeholderGradient(i)}"></span>
			{/each}
		</div>
	{:else}
		<div class="faces-row">
			{#each faces as face (face.id)}
				<a class="named-tile" href={`/accounts/${encodeURIComponent(face.acct)}`} title="@{face.acct}">
					<span class="disc"><img src={face.avatar} alt={face.username} loading="lazy" /></span>
					<span class="face-name">{@html sanitizeHtml(face.display_name || face.username)}</span>
				</a>
			{/each}
			{#if namedUnknownCount > 0}
				<div class="cluster">
					{#each { length: namedUnknownCount } as _, i (i)}
						<span class="disc placeholder" style="background-image: {placeholderGradient(i)}"></span>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</section>

<style>
	.people-title {
		margin: 0 0 10px;
		font-size: 13px;
		font-weight: 700;
		color: var(--text);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}
	.people-view-all {
		float: right;
		font-size: 11px;
		font-weight: 600;
		text-transform: none;
		letter-spacing: normal;
		color: var(--primary);
	}
	.people-count {
		color: var(--secondary-text);
		font-weight: 600;
	}
	.people-empty {
		margin: 0;
		color: var(--secondary-text);
		font-size: 13px;
	}

	.disc {
		display: flex;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px solid var(--border-color);
		background-size: cover;
		overflow: hidden;
	}
	.disc img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.faces-row {
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: 8px;
	}
	.named-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 52px;
		gap: 4px;
		text-decoration: none;
	}
	.named-tile:hover {
		text-decoration: none;
	}
	.face-name {
		font-size: 10px;
		line-height: 1.2;
		color: var(--secondary-text);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: center;
	}

	/* The unknown-remainder cluster, same disc size as a real avatar, color
	   (a gradient, not a photo) is the only thing that marks it as unknown.
	   Hovering fans the discs apart instead of leaving them stacked tight. */
	.cluster {
		display: inline-flex;
		align-items: center;
	}
	.cluster .disc {
		margin-left: -14px;
		border: 2px solid var(--card-bg, var(--dialog-bg, #fff));
		transition: margin-left 160ms ease;
	}
	.cluster .disc:first-child {
		margin-left: 0;
	}
	.cluster:hover .disc {
		margin-left: -2px;
	}
</style>
