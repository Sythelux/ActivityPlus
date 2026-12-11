<script lang="ts">
	import { ARCHETYPE_COLOR, type ArchetypeValue } from '$lib/wrapped/archetypes';

	/**
	 * The archetype's picture: a flat badge, a solid circle in the archetype's
	 * colour token with a white emblem, and the user's avatar stuck on its
	 * upper left edge. Hidden, the badge is a neutral circle with a question
	 * mark. Kept behind this one component so other art can replace it later.
	 * Colours come from tokens only: the circle from `--ring`, the emblem from
	 * `currentColor`.
	 */
	let {
		archetype,
		avatar = null,
		revealed
	}: { archetype: ArchetypeValue | null; avatar?: string | null; revealed: boolean } = $props();

	const ring = $derived(revealed && archetype ? ARCHETYPE_COLOR[archetype] : 'var(--secondary-text)');
	const emblem = $derived(revealed ? archetype : null);
</script>

<span class="art" style:--ring={ring} aria-hidden="true">
	<svg class="badge" viewBox="0 0 64 64">
		<circle cx="32" cy="32" r="32" fill="var(--ring)" />
		{#if emblem === 'booster'}
			<path d="M24 19 Q46 32 24 46" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
			<path d="M24 19 V46" stroke="currentColor" stroke-width="1.5" />
			<path d="M13 32 H49" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
			<path d="M52 32 L44 27 V37 Z" fill="currentColor" />
			<path d="M13 32 L9 27 M13 32 L9 37 M17 32 L13 27 M17 32 L13 37" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
		{:else if emblem === 'replier'}
			<ellipse cx="22" cy="26" rx="10" ry="9" fill="currentColor" />
			<ellipse cx="42" cy="26" rx="10" ry="9" fill="currentColor" />
			<ellipse cx="25" cy="40" rx="7" ry="7" fill="currentColor" />
			<ellipse cx="39" cy="40" rx="7" ry="7" fill="currentColor" />
			<rect x="30" y="20" width="4" height="26" rx="2" fill="var(--ring)" />
			<path d="M30 18 L26 11 M34 18 L38 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
		{:else if emblem === 'pollster'}
			<circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="3" />
			<path d="M32 17 L37 32 H27 Z" fill="currentColor" />
			<path d="M32 47 L37 32 H27 Z" fill="currentColor" opacity="0.5" />
			<circle cx="32" cy="32" r="2" fill="var(--ring)" />
		{:else if emblem === 'lurker'}
			<path d="M25 48 L27 20 Q32 13 37 20 L39 48 Z" fill="currentColor" />
			<rect x="14" y="47" width="36" height="4" rx="2" fill="currentColor" />
		{:else if emblem === 'oracle'}
			<circle cx="32" cy="28" r="14" fill="currentColor" />
			<path d="M19 51 L24 41 H40 L45 51 Z" fill="currentColor" />
			<path d="M25 25 Q27 20 33 19" fill="none" stroke="var(--ring)" stroke-width="2.5" stroke-linecap="round" />
		{:else if !revealed}
			<text x="32" y="43" text-anchor="middle" font-size="32" font-weight="700" fill="currentColor">?</text>
		{/if}
	</svg>
	{#if avatar}
		<img class="avatar" src={avatar} alt="" width="40" height="40" />
	{/if}
</span>

<style>
	.art {
		position: relative;
		flex: none;
		display: block;
		width: 104px;
		height: 104px;
		margin: 8px 0 0 8px;
		color: var(--area-on-fill);
	}
	.badge {
		display: block;
		width: 100%;
		height: 100%;
	}
	.avatar {
		position: absolute;
		top: -8px;
		left: -8px;
		box-sizing: border-box;
		width: 44px;
		height: 44px;
		border: 3px solid var(--card-bg);
		border-radius: 50%;
		object-fit: cover;
		background: var(--card-bg);
	}
</style>
