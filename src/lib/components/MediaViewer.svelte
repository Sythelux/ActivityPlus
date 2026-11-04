<script lang="ts">
	import { browser } from '$app/environment';
	import { tick } from 'svelte';
	import type { Entity } from 'megalodon';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		EASE_LINEAR,
		EASE_OUT,
		MEDIA_CLOSE_MS,
		MEDIA_SWAP_MS,
		SHEET_MS,
		prefersReducedMotion,
		wait
	} from '$lib/motion';

	/**
	 * MediaViewer: full-screen slideshow for image attachments.
	 *
	 * Built on the native `<dialog>` + `showModal()` + `::backdrop` (native dialog was chosen over a hand-rolled overlay: free focus
	 * trap, Esc handling and focus restore). Images only: gifv/video/audio
	 * keep their native inline controls and never open this.
	 *
	 * The parent passes its image attachments; this component filters and
	 * indexes them itself, so the caller only picks the clicked one.
	 *
	 * The flight: when the caller supplies `origin`, opening animates
	 * the viewer's own image from the clicked thumbnail's rect to its
	 * contain-fit rect, with the dark frame fading in underneath, and closing
	 * returns it to the thumbnail, re-measured at close time, because the
	 * masonry lake may have scrolled. It is the same element, never a clone:
	 * the identical bitmap flies, so there is no end-swap.
	 */

	/** Cap on the pre-flight decode wait: a stuck bitmap must not hide the photo. */
	const DECODE_WAIT_MS = 1200;
	/** The frame fades in over this share of the open flight, behind the photo. */
	const FRAME_FRACTION = 0.6;

	let {
		open = false,
		media = [],
		startIndex = 0,
		origin = null,
		onclose
	}: {
		/** When true the dialog is shown (`showModal`). */
		open?: boolean;
		/** Attachments to browse, filtered to `type === 'image'` here. */
		media?: Entity.Attachment[];
		/** Index into the filtered image list to show when opened. */
		startIndex?: number;
		/**
		 * The element the flight starts from and returns to, for image `index`
		 * in the filtered list (the clicked thumbnail). Omitted ⇒ no flight.
		 */
		origin?: ((index: number) => Element | null) | null;
		/** Called when the viewer should close (Esc, ×, backdrop click). */
		onclose?: () => void;
	} = $props();

	const images = $derived(media.filter((attachment) => attachment.type === 'image'));

	let index = $state(0);
	let dialogEl = $state<HTMLDialogElement | null>(null);
	let backdropEl = $state<HTMLDivElement | null>(null);
	let imageEl = $state<HTMLImageElement | null>(null);

	/** The flight in the air: open, close, or an album swap. */
	let flight: Animation | null = null;
	/** The frame's own fade, cancelled whenever a new one starts. */
	let frameFade: Animation | null = null;
	/** A close flight is running: the `close` event is ours to notify. */
	let closing = false;
	/**
	 * Bumped by every new gesture. A flight that wakes up from an `await` (a
	 * decode, a finished animation) and finds a newer generation in charge
	 * drops its work instead of fighting the gesture that replaced it.
	 */
	let generation = 0;

	const image = $derived(images[Math.min(index, images.length - 1)] ?? null);
	const caption = $derived(image?.description ?? '');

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
				void playOpen();
			}
		} else if (dialogEl.open && !closing) {
			void requestClose();
		}
	});

	function rectOf(element: Element | null): DOMRect | null {
		return element ? element.getBoundingClientRect() : null;
	}

	/** Where the photo comes from and goes back to: the thumbnail, re-measured. */
	function originRect(): DOMRect | null {
		return rectOf(origin?.(index) ?? null);
	}

	/**
	 * The FLIP pair: from the thumbnail's rect to the viewer's own image box,
	 * expressed as a transform on the image (origin top-left), so the flight
	 * never touches layout.
	 */
	function flightFrames(source: DOMRect, target: DOMRect): Keyframe[] {
		const scaleX = target.width > 0 ? source.width / target.width : 1;
		const scaleY = target.height > 0 ? source.height / target.height : 1;
		return [
			{
				transform: `translate(${source.left - target.left}px, ${source.top - target.top}px) scale(${scaleX}, ${scaleY})`
			},
			{ transform: 'none' }
		];
	}

	/** Resolve once the bitmap can be painted, so an empty box never flies. */
	async function waitForBitmap(img: HTMLImageElement): Promise<void> {
		if (img.complete && img.naturalWidth > 0) return;
		await Promise.race([img.decode().catch(() => undefined), wait(DECODE_WAIT_MS)]);
	}

	/** Await an animation, swallowing the cancel so the caller always continues. */
	async function settle(animation: Animation | null): Promise<void> {
		if (!animation) return;
		try {
			await animation.finished;
		} catch {
			// cancelled mid-flight: fall through to whatever replaced it
		}
	}

	/** Fade the dark frame (the read-the-photo backdrop) to `to`. */
	function fadeFrame(from: number, to: number, duration: number): void {
		if (!backdropEl) return;
		frameFade?.cancel();
		frameFade = backdropEl.animate([{ opacity: from }, { opacity: to }], {
			duration,
			easing: EASE_LINEAR,
			fill: 'both'
		});
	}

	function clearFlight(): void {
		flight?.cancel();
		flight = null;
		if (imageEl) {
			imageEl.style.willChange = '';
			imageEl.style.opacity = '';
		}
	}

	/** Take over from any flight still in the air. */
	function begin(): number {
		clearFlight();
		generation += 1;
		return generation;
	}

	/**
	 * Open: hold the bitmap until it can be painted, then fly it from the
	 * thumbnail to its place in the stage while the frame fades in under it.
	 * Reduced motion (either source) and a missing origin show it in place.
	 */
	async function playOpen(): Promise<void> {
		const img = imageEl;
		if (!img) return;
		const gen = begin();
		const source = originRect();
		if (!source || prefersReducedMotion()) return;
		img.style.opacity = '0';
		await waitForBitmap(img);
		if (gen !== generation) return;
		const target = rectOf(img);
		if (!target || target.width < 1 || target.height < 1) {
			img.style.opacity = '';
			return;
		}
		img.style.opacity = '';
		img.style.willChange = 'transform';
		fadeFrame(0, 1, Math.round(SHEET_MS * FRAME_FRACTION));
		const air = img.animate(flightFrames(source, target), {
			duration: SHEET_MS,
			easing: EASE_OUT,
			fill: 'both'
		});
		flight = air;
		await settle(air);
		if (gen === generation) clearFlight();
	}

	/**
	 * Close: return the photo to its thumbnail and only then close the dialog,
	 * so the reader lands back where they were reading. Roughly 2:1 shorter
	 * than the open flight: dismissing should feel like relief.
	 */
	async function playClose(): Promise<void> {
		const img = imageEl;
		const gen = begin();
		const source = originRect();
		if (!img || !source || prefersReducedMotion()) return;
		const target = rectOf(img);
		if (!target || target.width < 1 || target.height < 1) return;
		img.style.willChange = 'transform';
		fadeFrame(1, 0, MEDIA_CLOSE_MS);
		const frames = flightFrames(source, target);
		const air = img.animate([frames[1], frames[0]], {
			duration: MEDIA_CLOSE_MS,
			easing: EASE_OUT,
			fill: 'both'
		});
		flight = air;
		await settle(air);
		if (gen === generation) clearFlight();
	}

	/**
	 * Every dismissal goes through here: the flight runs first, the dialog's
	 * own `close` event then tells the parent (see `onDialogClose`).
	 */
	async function requestClose(): Promise<void> {
		if (closing) return;
		closing = true;
		try {
			await playClose();
		} finally {
			closing = false;
			if (backdropEl) {
				frameFade?.cancel();
				frameFade = null;
				backdropEl.style.opacity = '';
			}
			if (dialogEl?.open) dialogEl.close();
		}
	}

	/**
	 * Album navigation: the next image swaps in place over 120ms. Browsing
	 * several photos is one continuous act, never a second flight.
	 */
	async function show(next: number): Promise<void> {
		if (images.length === 0) return;
		const gen = begin();
		index = (next + images.length) % images.length;
		await tick();
		const img = imageEl;
		if (!img || prefersReducedMotion() || gen !== generation) return;
		const air = img.animate([{ opacity: 0 }, { opacity: 1 }], {
			duration: MEDIA_SWAP_MS,
			easing: EASE_LINEAR
		});
		flight = air;
		await settle(air);
		if (gen === generation) clearFlight();
	}

	function prev(): void {
		void show(index - 1);
	}

	function next(): void {
		void show(index + 1);
	}

	function close(): void {
		void requestClose();
	}

	/** Native dialog 'close' (Esc, `close()`), tell the parent to flip `open`. */
	function onDialogClose(): void {
		if (open) onclose?.();
	}

	/** Escape: run the flight instead of letting the dialog vanish. */
	function onDialogCancel(event: Event): void {
		event.preventDefault();
		void requestClose();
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
	oncancel={onDialogCancel}
	onclick={onBackdropClick}
	aria-label={$t(I18nTags.statusCard.alt_text)}
>
	{#if images.length > 0}
		<!-- The dark frame, animated as its own layer so it can arrive with the
		     photo instead of appearing behind it. The dialog's ::backdrop stays
		     static: it is only the narrow rim outside this box. -->
		<div class="viewer-backdrop" bind:this={backdropEl} aria-hidden="true"></div>

		<div class="viewer-stage">
			{#if images.length > 1}
				<button class="viewer-nav prev" type="button" aria-label={$t(I18nTags.statusCard.prev_image)} onclick={prev}>
					<span class="material-symbols-outlined">chevron_left</span>
				</button>
			{/if}

			<img class="viewer-image" bind:this={imageEl} src={image?.url ?? ''} alt={image?.description ?? ''} />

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
		/* The frame is its own layer (`.viewer-backdrop`) so it can fade in
		   under the flying photo; the dialog box itself stays transparent. */
		background: transparent;
		color: #f2f2f2;
		overflow: hidden;
	}
	.media-viewer::backdrop {
		background: rgba(0, 0, 0, 0.85);
	}

	.viewer-backdrop {
		position: absolute;
		inset: 0;
		z-index: 0;
		background: #141414;
	}

	.viewer-stage {
		position: relative;
		z-index: 1;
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
		/* The flight is a transform on this element, anchored at its top-left
		   corner so the scale maps onto the thumbnail's rect exactly. */
		transform-origin: top left;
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
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		height: 72px;
		padding: 0 64px;
	}

	.viewer-counter {
		font-size: var(--type-body-size);
		color: #cfcfcf;
		white-space: nowrap;
	}

	.viewer-caption {
		margin: 0;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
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
		z-index: 2;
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
