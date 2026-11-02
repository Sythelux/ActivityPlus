<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * MediaViewer: full-screen slideshow for image attachments (issue #53).
	 *
	 * Built on the native `<dialog>` + `showModal()` + `::backdrop` (the
	 * research picked native dialog over a hand-rolled overlay: free focus
	 * trap, Esc handling and focus restore). Images only: gifv/video/audio
	 * keep their native inline controls and never open this.
	 *
	 * The parent passes its image attachments; this component filters and
	 * indexes them itself, so the caller only picks the clicked one.
	 */

	let {
		open = false,
		media = [],
		startIndex = 0,
		onclose
	}: {
		/** When true the dialog is shown (`showModal`). */
		open?: boolean;
		/** Attachments to browse, filtered to `type === 'image'` here. */
		media?: Entity.Attachment[];
		/** Index into the filtered image list to show when opened. */
		startIndex?: number;
		/** Called when the viewer should close (Esc, ×, backdrop click). */
		onclose?: () => void;
	} = $props();

	const images = $derived(media.filter((attachment) => attachment.type === 'image'));

	let index = $state(0);
	let dialogEl = $state<HTMLDialogElement | null>(null);

	/** Keep the dialog open/closed in sync with the `open` prop. */
	$effect(() => {
		if (!browser || !dialogEl) return;
		if (open) {
			index = Math.min(Math.max(0, startIndex), Math.max(0, images.length - 1));
			if (!dialogEl.open) {
				try {
					dialogEl.showModal();
				} catch {
					// already open (re-entrant), nothing to do
				}
			}
		} else if (dialogEl.open) {
			dialogEl.close();
		}
	});

	const image = $derived(images[Math.min(index, images.length - 1)] ?? null);
	const caption = $derived(image?.description ?? '');

	function prev(): void {
		if (images.length === 0) return;
		index = (index - 1 + images.length) % images.length;
	}

	function next(): void {
		if (images.length === 0) return;
		index = (index + 1) % images.length;
	}

	function close(): void {
		if (dialogEl?.open) dialogEl.close();
		onclose?.();
	}

	/** Native dialog 'close' (Esc, `close()`), tell the parent to flip `open`. */
	function onDialogClose(): void {
		if (open) onclose?.();
	}

	/** Click on the ::backdrop area (outside the content box) closes. */
	function onBackdropClick(event: MouseEvent): void {
		if (event.target === dialogEl) close();
	}
</script>

<dialog
	class="media-viewer"
	bind:this={dialogEl}
	onclose={onDialogClose}
	onclick={onBackdropClick}
	aria-label={$t(I18nTags.statusCard.alt_text)}
>
	{#if images.length > 0}
		<div class="viewer-stage">
			{#if images.length > 1}
				<button class="viewer-nav prev" type="button" aria-label={$t(I18nTags.statusCard.prev_image)} onclick={prev}>
					<span class="material-symbols-outlined">chevron_left</span>
				</button>
			{/if}

			<img class="viewer-image" src={image?.url ?? ''} alt={image?.description ?? ''} />

			{#if images.length > 1}
				<button class="viewer-nav next" type="button" aria-label={$t(I18nTags.statusCard.next_image)} onclick={next}>
					<span class="material-symbols-outlined">chevron_right</span>
				</button>
			{/if}
		</div>

		<div class="viewer-footer">
			{#if images.length > 1}
				<span class="viewer-counter">
					{$t(I18nTags.statusCard.media_counter, { current: index + 1, total: images.length })}
				</span>
			{/if}
			{#if caption}
				<p class="viewer-caption">{caption}</p>
			{/if}
		</div>

		<button class="viewer-close" type="button" aria-label={$t(I18nTags.statusCard.close)} onclick={close}>
			<span class="material-symbols-outlined">close</span>
		</button>
	{/if}
</dialog>

<style>
	.media-viewer {
		width: min(92vw, 1100px);
		height: min(88vh, 900px); /* fallback: no dvh support */
		height: min(88dvh, 900px);
		max-width: none;
		padding: 0;
		border: none;
		background: #141414;
		color: #f2f2f2;
		overflow: hidden;
	}
	.media-viewer::backdrop {
		background: rgba(0, 0, 0, 0.85);
	}

	.viewer-stage {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: calc(100% - 72px);
	}

	.viewer-image {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		display: block;
	}

	.viewer-nav {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.55);
		color: #fff;
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.viewer-nav:hover {
		background: rgba(255, 255, 255, 0.2);
	}
	.viewer-nav.prev {
		left: 8px;
	}
	.viewer-nav.next {
		right: 8px;
	}

	.viewer-footer {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		height: 72px;
		padding: 0 64px;
	}

	.viewer-counter {
		font-size: 13px;
		color: #cfcfcf;
		white-space: nowrap;
	}

	.viewer-caption {
		margin: 0;
		font-size: 13px;
		line-height: 20px;
		color: #f2f2f2;
		text-align: center;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
	}

	.viewer-close {
		position: absolute;
		top: 8px;
		right: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border: none;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.55);
		color: #fff;
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.viewer-close:hover {
		background: rgba(255, 255, 255, 0.2);
	}
</style>