<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { page } from '$app/state';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * A running gathering call. The room URL comes from the query string (the
	 * provider that created it); only https URLs are embedded.
	 */
	const url = $derived.by(() => {
		const raw = page.url.searchParams.get('url') ?? '';
		try {
			return new URL(raw).protocol === 'https:' ? raw : null;
		} catch {
			return null;
		}
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.gatherings.title)}, {APP_NAME}</title>
</svelte:head>

<div class="call">
	{#if url}
		<iframe
			title={$t(I18nTags.gatherings.title)}
			src={url}
			allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write"
		></iframe>
		<a class="new-tab" href={url} target="_blank" rel="noopener noreferrer">
			{$t(I18nTags.gatherings.open_new_tab)}
		</a>
	{:else}
		<p>{$t(I18nTags.gatherings.failed)}</p>
	{/if}
</div>

<style>
	.call {
		display: flex;
		flex-direction: column;
		/* The one page that must fill the viewport: it subtracts the fixed chrome
		   (`--shell-offset`) instead of a hand-written number (theme.css). */
		height: calc(100vh - var(--shell-offset)); /* fallback: no dvh support */
		height: calc(100dvh - var(--shell-offset));
		padding: 8px;
	}
	iframe {
		flex: 1;
		width: 100%;
		border: none;
	}
	.new-tab {
		align-self: flex-end;
		margin-top: 6px;
		font-size: var(--type-body-size);
	}
</style>
