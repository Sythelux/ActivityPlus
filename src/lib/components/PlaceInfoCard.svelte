<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A place-page card with the mid-2013 coloured top rule (`Scripts/.out/
	 * frames/local-mid2013-place-page-layouts/` 0004/0014: Contact information
	 * green, Review summary orange-red, Photos / People blue). Square 2px
	 * card per DESIGN.md; the rule colour comes from theme tokens.
	 */
	let {
		title,
		tone,
		action,
		children
	}: {
		title: string;
		tone: 'green' | 'orange' | 'blue';
		/** Optional control at the title's right (e.g. "Write a review"). */
		action?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="info-card tone-{tone}">
	<header class="info-head">
		<h2 class="info-title">{title}</h2>
		{#if action}{@render action()}{/if}
	</header>
	{@render children()}
</section>

<style>
	.info-card {
		border: 1px solid var(--border-color);
		border-top: 3px solid var(--rule);
		/* Square top under the coloured rule (frames show a flat rule edge); 2px only at the bottom. */
		border-radius: 0 0 2px 2px;
		background: var(--card-bg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		padding: 16px 20px 20px;
	}
	.tone-green {
		--rule: var(--success);
	}
	.tone-orange {
		--rule: var(--warning);
	}
	.tone-blue {
		--rule: var(--info);
	}
	.info-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 12px;
	}
	.info-title {
		margin: 0;
		font-size: 18px;
		font-weight: 400;
		color: var(--text);
	}
</style>
