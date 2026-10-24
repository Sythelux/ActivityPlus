<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/** The places tabs' page header, Explore's pattern: section label, title, one-line sub. */
	let { title, sub }: { title: string; sub: string } = $props();
</script>

<header class="page-header">
	<span class="page-eyebrow primary-text-color">{$t(I18nTags.places.title)}</span>
	<h1 class="page-title">{title}</h1>
	<p class="page-sub secondary-read-text-color">{sub}</p>
</header>

<style>
	.page-header {
		margin-bottom: 16px;
		max-width: 720px;
	}
	/* Sentence case, no tracking: DESIGN.md bans uppercase / letter-spaced labels. */
	.page-eyebrow {
		display: block;
		font-size: 13px;
		font-weight: 700;
		margin-bottom: 4px;
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}
</style>
