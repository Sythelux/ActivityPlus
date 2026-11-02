<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A single About-tab card (2013 profile): coloured top border, a title, and
	 * an optional "Edit" affordance for the owner. Contents are supplied by the
	 * page (Story, Basic information, Links, People: see
	 * docs/research/reference-2013-2013-profile.md §4).
	 */
	let {
		title,
		accent,
		editable = false,
		editLabel,
		onedit,
		children
	}: {
		title: string;
		/** CSS colour for the card's top border. */
		accent: string;
		editable?: boolean;
		editLabel?: string;
		onedit?: () => void;
		children: Snippet;
	} = $props();
</script>

<section class="about-card card-surface" style:border-top-color={accent}>
	<header class="about-head">
		<h2 class="about-title">{title}</h2>
		{#if editable}
			<button class="about-edit" type="button" disabled={!onedit} onclick={onedit}>
				{editLabel ?? 'Edit'}
			</button>
		{/if}
	</header>
	<div class="about-body">
		{@render children()}
	</div>
</section>

<style>
	.about-card {
		/* `.card-surface` owns the rest chrome (#105). The 3px accent rule on top
		   is this card's role, so it overrides the surface's hairline top border. */
		border-top: 3px solid var(--secondary, #4285f4);
		padding: 14px 16px 16px;
		/* A grid item: never let long content widen the column. */
		min-width: 0;
	}
	.about-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 10px;
	}
	.about-title {
		margin: 0;
		font-size: 14px;
		font-weight: 700;
		color: var(--text);
	}
	.about-edit {
		border: none;
		background: none;
		padding: 0;
		font-family: var(--font-family);
		font-size: 12px;
		color: var(--secondary);
		cursor: pointer;
	}
	.about-edit:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
