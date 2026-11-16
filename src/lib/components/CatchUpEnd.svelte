<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The 2013 end-of-stream marker: a hairline rule with a grey home disc on
	 * it, then one sentence. It is what makes a catch-up set visibly finite.
	 *
	 * The app's existing ends (`FeedEnd.svelte`, the waterfall's sentinel) are a
	 * sentence only, so this is the one place the rule and disc are drawn. It
	 * is static: nothing animates in, so reduced motion needs no special case.
	 */
	let { label = I18nTags.catchUp.end }: { label?: string } = $props();
</script>

<div class="end" role="status">
	<div class="rule" aria-hidden="true">
		<span class="disc"><span class="material-symbols-outlined glyph">home</span></span>
	</div>
	<p class="sentence">{$t(label)}</p>
</div>

<style>
	.end {
		padding: 32px 0 40px;
		text-align: center;
	}
	.rule {
		position: relative;
		height: 32px;
		margin: 0 auto;
		max-width: var(--content-max-width);
	}
	/* The hairline runs behind the disc and is cut by its page-coloured ring. */
	.rule::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		border-top: 1px solid var(--border-color);
	}
	.disc {
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--border-color);
		color: var(--secondary-text);
		box-shadow: 0 0 0 6px var(--background);
	}
	.glyph {
		font-size: var(--icon-nav);
	}
	.sentence {
		margin: 8px 0 0;
		color: var(--secondary-text);
	}
</style>
