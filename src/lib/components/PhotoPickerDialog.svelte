<script lang="ts">
	import { browser } from '$app/environment';
	import { tick, untrack } from 'svelte';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getAccountStatuses, updateProfileImages } from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import Notice from '$lib/components/Notice.svelte';

	/**
	 * PhotoPickerDialog: the shared "Select photo" dialog from the 2013
	 * profile flow (docs/research/reference-2013-2013-profile.md §7). One picker
	 * for both the profile photo and the cover; only the title, crop aspect and
	 * confirm label change (`mode`). Upload from disk or pick one of your own
	 * photos, then crop and save.
	 *
	 * The crop box is draggable and resizable (pointer events); images are
	 * cropped and downscaled on a canvas to Mastodon's shapes (avatar 400×400,
	 * cover 1500×500) and uploaded as multipart by `updateProfileImages`.
	 */
	let {
		mode,
		open = false,
		onclose,
		onsaved
	}: {
		mode: 'avatar' | 'cover';
		open?: boolean;
		onclose?: () => void;
		onsaved?: (account: Entity.Account) => void;
	} = $props();

	const MAX_BYTES = 2 * 1024 * 1024;
	const MIN_CROP = 48;

	const isAvatar = $derived(mode === 'avatar');
	const targetAspect = $derived(isAvatar ? 1 : 3);
	const outputWidth = $derived(isAvatar ? 400 : 1500);
	const outputHeight = $derived(isAvatar ? 400 : 500);

	type Source = 'upload' | 'your-photos';
	type Crop = { x: number; y: number; w: number; h: number };
	type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

	let source = $state<Source>('upload');
	let imageSrc = $state<string | null>(null);
	let fileName = $state('');
	let dragging = $state(false);
	let loadingPhotos = $state(false);
	let saving = $state(false);
	let error = $state<string | null>(null);

	let yourPhotos = $state<{ id: string; preview: string; url: string }[]>([]);

	let stageEl = $state<HTMLDivElement | null>(null);
	let imgEl = $state<HTMLImageElement | null>(null);
	let dialogEl = $state<HTMLDivElement | null>(null);
	let fileInputEl = $state<HTMLInputElement | null>(null);

	let displayW = $state(0);
	let displayH = $state(0);
	let crop = $state<Crop>({ x: 0, y: 0, w: 0, h: 0 });
	let dragMode: DragMode | null = null;
	let dragStart = { px: 0, py: 0, crop: { x: 0, y: 0, w: 0, h: 0 } };

	function reset(): void {
		if (imageSrc?.startsWith('blob:')) URL.revokeObjectURL(imageSrc);
		source = 'upload';
		imageSrc = null;
		fileName = '';
		dragging = false;
		loadingPhotos = false;
		saving = false;
		error = null;
		yourPhotos = [];
		displayW = 0;
		displayH = 0;
		crop = { x: 0, y: 0, w: 0, h: 0 };
	}

	function close(): void {
		onclose?.();
	}

	// Fresh open resets the dialog, and focus moves into it (Esc/× close).
	// `untrack` matters: `reset()` reads reactive state (imageSrc), and without
	// it this effect would depend on imageSrc and wipe the just-picked image.
	$effect(() => {
		if (!browser || !open) return;
		untrack(() => reset());
		void tick().then(() => dialogEl?.focus());
	});

	// Safety net for cached / blob images whose `load` can fire before the
	// element binding is in place: measure once the image is decoded.
	$effect(() => {
		void imageSrc;
		const img = untrack(() => imgEl);
		if (img && img.complete && img.naturalWidth > 0) untrack(() => measure());
	});

	// Esc closes; Tab is trapped inside the dialog.
	function onKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
			return;
		}
		if (event.key !== 'Tab' || !dialogEl) return;
		const focusable = dialogEl.querySelectorAll<HTMLElement>(
			'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
		);
		if (focusable.length === 0) return;
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	function loadFile(file: File): void {
		if (!file.type.startsWith('image/')) {
			error = 'Please choose an image file.';
			return;
		}
		if (imageSrc?.startsWith('blob:')) URL.revokeObjectURL(imageSrc);
		error = null;
		fileName = file.name;
		imageSrc = URL.createObjectURL(file);
	}

	function onFileInput(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) loadFile(file);
		input.value = '';
	}

	function onDrop(event: DragEvent): void {
		event.preventDefault();
		dragging = false;
		const file = event.dataTransfer?.files?.[0];
		if (file) loadFile(file);
	}

	async function selectSource(next: Source): Promise<void> {
		source = next;
		if (next === 'your-photos' && yourPhotos.length === 0 && !loadingPhotos) {
			loadingPhotos = true;
			error = null;
			try {
				const me = $auth.currentUserAccount;
				if (me) {
					const statuses = await getAccountStatuses(me.id, { onlyMedia: true });
					const found: { id: string; preview: string; url: string }[] = [];
					for (const status of statuses) {
						for (const attachment of status.media_attachments) {
							if (attachment.type !== 'image') continue;
							found.push({
								id: attachment.id,
								preview: attachment.preview_url || attachment.url,
								url: attachment.url
							});
						}
					}
					yourPhotos = found;
				}
			} catch {
				error = $t(I18nTags.profile.picker_error);
			} finally {
				loadingPhotos = false;
			}
		}
	}

	async function pickExisting(url: string): Promise<void> {
		error = null;
		try {
			// Fetch to a blob so the canvas export is never tainted by CORS.
			const res = await fetch(url, { mode: 'cors' });
			if (!res.ok) throw new Error('fetch failed');
			const blob = await res.blob();
			if (imageSrc?.startsWith('blob:')) URL.revokeObjectURL(imageSrc);
			fileName = 'photo.jpg';
			imageSrc = URL.createObjectURL(blob);
		} catch {
			error = $t(I18nTags.profile.picker_error);
		}
	}

	// --- Crop geometry -----------------------------------------------------

	function measure(): void {
		if (!imgEl) return;
		displayW = imgEl.clientWidth;
		displayH = imgEl.clientHeight;
		initCrop();
	}

	function initCrop(): void {
		if (displayW === 0 || displayH === 0) return;
		let cw = displayW;
		let ch = cw / targetAspect;
		if (ch > displayH) {
			ch = displayH;
			cw = ch * targetAspect;
		}
		crop = { x: (displayW - cw) / 2, y: (displayH - ch) / 2, w: cw, h: ch };
	}

	function onImageLoad(): void {
		measure();
	}

	function onStagePointerDown(event: PointerEvent, mode: DragMode): void {
		event.preventDefault();
		dragMode = mode;
		dragStart = { px: event.clientX, py: event.clientY, crop: { ...crop } };
		stageEl?.setPointerCapture(event.pointerId);
	}

	function onStagePointerMove(event: PointerEvent): void {
		if (!dragMode) return;
		const dx = event.clientX - dragStart.px;
		const dy = event.clientY - dragStart.py;
		const s = dragStart.crop;

		if (dragMode === 'move') {
			crop = {
				...crop,
				x: Math.min(Math.max(s.x + dx, 0), displayW - s.w),
				y: Math.min(Math.max(s.y + dy, 0), displayH - s.h)
			};
			return;
		}

		// Resize from a corner, keeping the aspect and the opposite corner fixed.
		const signX = dragMode === 'ne' || dragMode === 'se' ? 1 : -1;
		const signY = dragMode === 'sw' || dragMode === 'se' ? 1 : -1;
		const anchorX = signX > 0 ? s.x : s.x + s.w;
		const anchorY = signY > 0 ? s.y : s.y + s.h;
		const rawW = (signX > 0 ? s.w + dx : s.w - dx);
		let w = Math.max(MIN_CROP, rawW);
		// Fit within the bounds from the fixed anchor.
		const maxW = Math.min(
			signX > 0 ? displayW - anchorX : anchorX,
			(signY > 0 ? displayH - anchorY : anchorY) * targetAspect
		);
		w = Math.min(w, maxW);
		const h = w / targetAspect;
		const x = signX > 0 ? anchorX : anchorX - w;
		const y = signY > 0 ? anchorY : anchorY - h;
		crop = { x, y, w, h };
	}

	function onStagePointerUp(): void {
		dragMode = null;
	}

	async function rotate(direction: -1 | 1): Promise<void> {
		if (!imgEl) return;
		const src = imgEl;
		const nw = src.naturalWidth;
		const nh = src.naturalHeight;
		const canvas = document.createElement('canvas');
		canvas.width = nh;
		canvas.height = nw;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.translate(canvas.width / 2, canvas.height / 2);
		ctx.rotate((direction * 90 * Math.PI) / 180);
		ctx.drawImage(src, -nw / 2, -nh / 2);
		const url = canvas.toDataURL('image/jpeg', 0.92);
		if (imageSrc?.startsWith('blob:')) URL.revokeObjectURL(imageSrc);
		imageSrc = url;
		await tick();
		measure();
	}

	// --- Export & save -----------------------------------------------------

	function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
		return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality));
	}

	async function exportBlob(): Promise<Blob> {
		if (!imgEl) throw new Error('No image');
		const nw = imgEl.naturalWidth;
		const nh = imgEl.naturalHeight;
		const scaleX = nw / displayW;
		const scaleY = nh / displayH;

		const canvas = document.createElement('canvas');
		canvas.width = outputWidth;
		canvas.height = outputHeight;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('No canvas');
		ctx.drawImage(
			imgEl,
			crop.x * scaleX,
			crop.y * scaleY,
			crop.w * scaleX,
			crop.h * scaleY,
			0,
			0,
			outputWidth,
			outputHeight
		);

		let quality = 0.9;
		let blob = await canvasToBlob(canvas, quality);
		while (blob && blob.size > MAX_BYTES && quality > 0.4) {
			quality -= 0.1;
			blob = await canvasToBlob(canvas, quality);
		}
		if (!blob) throw new Error('Encode failed');
		return blob;
	}

	async function save(): Promise<void> {
		if (saving || !imageSrc) return;
		saving = true;
		error = null;
		try {
			const blob = await exportBlob();
			const account = await updateProfileImages(isAvatar ? { avatar: blob } : { header: blob });
			onsaved?.(account);
			close();
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : $t(I18nTags.profile.picker_error);
		} finally {
			saving = false;
		}
	}

	async function openYourPhotos(): Promise<void> {
		await selectSource('your-photos');
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class="dialog"
			role="dialog"
			aria-modal="true"
			aria-label={isAvatar
				? $t(I18nTags.profile.picker_select_avatar)
				: $t(I18nTags.profile.picker_select_cover)}
			tabindex="-1"
			bind:this={dialogEl}
			onkeydown={onKeydown}
		>
			<header class="dialog-head">
				<h2 class="dialog-title">
					{isAvatar
						? $t(I18nTags.profile.picker_select_avatar)
						: $t(I18nTags.profile.picker_select_cover)}
				</h2>
				<button class="icon-btn" type="button" aria-label={$t(I18nTags.profile.picker_close)} onclick={close}>
					<span class="material-symbols-outlined">close</span>
				</button>
			</header>

			<div class="dialog-body" class:cropping={Boolean(imageSrc)}>
				{#if !imageSrc}
					<nav class="sources" aria-label={$t(I18nTags.profile.picker_source_upload)}>
						<button
							class="source-btn"
							class:active={source === 'upload'}
							type="button"
							onclick={() => selectSource('upload')}
						>
							{$t(I18nTags.profile.picker_source_upload)}
						</button>
						<button
							class="source-btn"
							class:active={source === 'your-photos'}
							type="button"
							onclick={openYourPhotos}
						>
							{$t(I18nTags.profile.picker_source_your_photos)}
						</button>
					</nav>
				{/if}

				<div class="panel">
					{#if imageSrc}
						<p class="breadcrumb">{source === 'upload' ? $t(I18nTags.profile.picker_source_upload) : $t(I18nTags.profile.picker_source_your_photos)} › {fileName}</p>
						<p class="crop-hint">
							{isAvatar
								? $t(I18nTags.profile.picker_crop_hint_avatar)
								: $t(I18nTags.profile.picker_crop_hint_cover)}
						</p>
						<div class="stage-wrap">
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								class="stage"
								bind:this={stageEl}
								role="presentation"
								onpointermove={onStagePointerMove}
								onpointerup={onStagePointerUp}
								onpointercancel={onStagePointerUp}
							>
								<img
									class="crop-img"
									src={imageSrc}
									alt=""
									draggable="false"
									bind:this={imgEl}
									onload={onImageLoad}
								/>
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									class="crop-box"
									role="presentation"
									style:left="{crop.x}px"
									style:top="{crop.y}px"
									style:width="{crop.w}px"
									style:height="{crop.h}px"
									onpointerdown={(e) => onStagePointerDown(e, 'move')}
								>
									<span
										class="handle nw"
										role="presentation"
										onpointerdown={(e) => {
											e.stopPropagation();
											onStagePointerDown(e, 'nw');
										}}
									></span>
									<span
										class="handle ne"
										role="presentation"
										onpointerdown={(e) => {
											e.stopPropagation();
											onStagePointerDown(e, 'ne');
										}}
									></span>
									<span
										class="handle sw"
										role="presentation"
										onpointerdown={(e) => {
											e.stopPropagation();
											onStagePointerDown(e, 'sw');
										}}
									></span>
									<span
										class="handle se"
										role="presentation"
										onpointerdown={(e) => {
											e.stopPropagation();
											onStagePointerDown(e, 'se');
										}}
									></span>
								</div>
							</div>
						</div>
						{#if isAvatar}
							<div class="rotate-row">
								<button class="rotate-btn" type="button" title={$t(I18nTags.profile.picker_rotate_left)} onclick={() => rotate(-1)} disabled={saving}>
									<span class="material-symbols-outlined">rotate_left</span>
								</button>
								<button class="rotate-btn" type="button" title={$t(I18nTags.profile.picker_rotate_right)} onclick={() => rotate(1)} disabled={saving}>
									<span class="material-symbols-outlined">rotate_right</span>
								</button>
							</div>
						{/if}
					{:else if source === 'upload'}
						<button
							class="dropzone"
							class:dragging
							type="button"
							ondragover={(e) => {
								e.preventDefault();
								dragging = true;
							}}
							ondragleave={() => (dragging = false)}
							ondrop={onDrop}
							onclick={() => fileInputEl?.click()}
						>
							<span class="drop-main">{$t(I18nTags.profile.picker_drop)}</span>
							<span class="drop-or">{$t(I18nTags.profile.picker_or)}</span>
							<span class="drop-btn primary-theme-bg-color">{$t(I18nTags.profile.picker_choose)}</span>
						</button>
						<input
							class="file-input"
							type="file"
							name="photo"
							accept="image/*"
							aria-label={$t(I18nTags.profile.picker_choose)}
							bind:this={fileInputEl}
							onchange={onFileInput}
						/>
					{:else if loadingPhotos}
						<p class="status-hint">{$t(I18nTags.profile.loading_photos)}</p>
					{:else if yourPhotos.length === 0}
						<p class="status-hint">{$t(I18nTags.profile.picker_no_photos)}</p>
					{:else}
						<div class="photo-grid">
							{#each yourPhotos as photo (photo.id)}
								<button class="photo-tile" type="button" onclick={() => pickExisting(photo.url)}>
									<img src={photo.preview} alt="" loading="lazy" />
								</button>
							{/each}
						</div>
					{/if}

					{#if error}
						<div class="dialog-error">
							<Notice tone="error" placement="inline">{error}</Notice>
						</div>
					{/if}
				</div>
			</div>

			<footer class="dialog-foot">
				<button
					class="primary-theme-bg-color confirm-btn"
					type="button"
					disabled={!imageSrc || saving}
					onclick={save}
				>
					{saving
						? $t(I18nTags.profile.picker_uploading)
						: isAvatar
							? $t(I18nTags.profile.picker_set_avatar)
							: $t(I18nTags.profile.picker_save)}
				</button>
				<button class="cancel-btn" type="button" onclick={close}>
					{$t(I18nTags.common.cancel)}
				</button>
			</footer>
		</div>
	</div>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 100;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 20px;
	}
	.dialog {
		width: min(720px, 100%);
		max-height: 92vh; /* fallback: no dvh support */
		max-height: 92dvh;
		display: flex;
		flex-direction: column;
		background: var(--dialog-bg, #fff);
		color: var(--text);
		border-radius: 2px;
		box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
		outline: none;
	}
	.dialog-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid var(--border-color, #e5e5e5);
	}
	.dialog-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
	}
	.icon-btn {
		border: none;
		background: none;
		color: var(--secondary-text);
		cursor: pointer;
		display: flex;
		padding: 4px;
		border-radius: 50%;
	}
	.icon-btn:hover {
		background: rgba(0, 0, 0, 0.06);
	}
	.dialog-body {
		display: grid;
		grid-template-columns: 160px 1fr;
		gap: 0;
		min-height: 360px;
		overflow: hidden;
	}
	.dialog-body.cropping {
		grid-template-columns: 1fr;
	}
	.sources {
		display: flex;
		flex-direction: column;
		border-right: 1px solid var(--border-color, #e5e5e5);
		padding: 12px 0;
	}
	.source-btn {
		text-align: left;
		border: none;
		background: none;
		padding: 10px 20px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		color: var(--text);
		cursor: pointer;
	}
	.source-btn:hover {
		background: rgba(0, 0, 0, 0.05);
	}
	.source-btn.active {
		color: var(--brand-mark, #db4437);
		font-weight: 600;
	}
	.panel {
		padding: 20px;
		overflow: auto;
	}
	.breadcrumb {
		margin: 0 0 6px;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--secondary-text);
	}
	.crop-hint {
		margin: 0 0 12px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.stage-wrap {
		display: flex;
		justify-content: center;
	}
	.stage {
		position: relative;
		display: inline-block;
		max-width: 100%;
		overflow: hidden;
		touch-action: none;
		user-select: none;
		line-height: 0;
	}
	.crop-img {
		display: block;
		max-width: 100%;
		max-height: 46vh; /* fallback: no dvh support */
		max-height: 46dvh;
		width: auto;
		height: auto;
		pointer-events: none;
		user-select: none;
	}
	.crop-box {
		position: absolute;
		border: 2px solid #fff;
		box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5);
		cursor: move;
		box-sizing: border-box;
	}
	.handle {
		position: absolute;
		width: 14px;
		height: 14px;
		background: #fff;
		border: 1px solid #888;
		border-radius: 2px;
	}
	.handle.nw {
		left: -7px;
		top: -7px;
		cursor: nwse-resize;
	}
	.handle.ne {
		right: -7px;
		top: -7px;
		cursor: nesw-resize;
	}
	.handle.sw {
		left: -7px;
		bottom: -7px;
		cursor: nesw-resize;
	}
	.handle.se {
		right: -7px;
		bottom: -7px;
		cursor: nwse-resize;
	}
	.rotate-row {
		display: flex;
		gap: 8px;
		margin-top: 12px;
	}
	.rotate-btn {
		border: 1px solid var(--border-color, #e5e5e5);
		background: none;
		border-radius: 4px;
		padding: 6px 10px;
		cursor: pointer;
		color: var(--secondary-text);
	}
	.rotate-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.dropzone {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		width: 100%;
		min-height: 240px;
		border: 2px dashed var(--track, #c2c6d5);
		border-radius: 4px;
		background: none;
		cursor: pointer;
		font-family: var(--font-family);
		color: var(--secondary-text);
	}
	.dropzone.dragging {
		border-color: var(--primary, #0058bd);
		background: color-mix(in srgb, var(--primary) 6%, transparent);
	}
	.drop-main {
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.drop-or {
		font-size: var(--type-body-size);
	}
	.drop-btn {
		border-radius: 4px;
		padding: 9px 18px;
		font-size: var(--type-button-size);
		font-weight: 600;
		/* Direct text node inside a primary-bg span, needs its own colour. */
		color: var(--alternate-text, #fff);
	}
	.file-input {
		display: none;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.photo-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		gap: 8px;
	}
	.photo-tile {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		overflow: hidden;
		padding: 0;
		cursor: pointer;
		background: #000;
	}
	.photo-tile img {
		display: block;
		width: 100%;
		height: 90px;
		object-fit: cover;
	}
	.dialog-error {
		margin-top: 12px;
	}
	.dialog-foot {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 14px 20px;
		border-top: 1px solid var(--border-color, #e5e5e5);
	}
	.confirm-btn {
		border: none;
		border-radius: 4px;
		padding: 9px 20px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
		/* Direct text node on a primary background, needs its own colour. */
		color: var(--alternate-text, #fff);
	}
	.confirm-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.cancel-btn {
		border: 1px solid var(--border-color, #e5e5e5);
		background: none;
		border-radius: 4px;
		padding: 9px 20px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
		cursor: pointer;
	}
	@media (max-width: 600px) {
		.overlay {
			padding: 0;
		}
		.dialog {
			width: 100%;
			height: 100%;
			max-height: none;
			border-radius: 0;
		}
		.dialog-body {
			grid-template-columns: 1fr;
		}
		.sources {
			flex-direction: row;
			border-right: none;
			border-bottom: 1px solid var(--border-color, #e5e5e5);
			overflow-x: auto;
		}
	}
</style>
