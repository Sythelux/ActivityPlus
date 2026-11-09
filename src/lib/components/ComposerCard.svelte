<script lang="ts">
	import { browser } from '$app/environment';
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getLists, postStatus, uploadMedia, searchAccounts, getRelationships } from '$lib/api';
	import { rankAccountMatches } from '$lib/search/accountSearch';
	import { composerTrigger, composerHosts } from '$lib/stores/composerTrigger';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { get } from 'svelte/store';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { COMPOSER_MORPH_MS, EASE_OUT, prefersReducedMotion } from '$lib/motion';

	/**
	 * ComposerCard: the expanded sharebox, reproducing the 2013 "About circles" walkthrough.
	 *
	 * What the walkthrough shows, and what this component does:
	 * - The collapsed feed card and the expanded sharebox are ONE surface. On
	 *   click the card already shows the expanded content, then glides from its
	 *   masonry slot to the centered row above the feed while growing (FLIP on
	 *   top/left/width: width is animated, not scaled, so text reflows instead
	 *   of stretching, exactly like the original).
	 * - The collapsed slot leaves the masonry at the same moment, so every feed
	 *   card re-flows under the sharebox and glides there (masonry transition).
	 * - Only the page background dims (#f5f5f5 → #e5e5e5); feed cards stay white.
	 * - Dragging a photo over the editor draws a yellow frame + a yellow hint
	 *   banner; dropping grows a grey media area with a progress bar, then the
	 *   photo fades in.
	 * - The audience field opens a fading dropdown; picking an entry turns it
	 *   into a blue pill.
	 *
	 * The card flies with position:fixed; while it is out of flow a spacer of
	 * the same height keeps the grid-template-rows wrapper (and therefore the
	 * feed below) from snapping.
	 */

	const STATUS_MAX_LENGTH = 500;
	const EXPANDED_SHADOW = '0 8px 24px rgba(0,0,0,.18)';
	/** Card rest shadow: one ordinary resting-card recipe. */
	const COLLAPSED_SHADOW = '0 1px 4px rgba(0,0,0,.14)';
	/** Border colours the flight animates between, read from the live theme. */
	function cssVar(name: string): string {
		if (typeof document === 'undefined') return '';
		return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	}
	/** Matches `.expanded-card { margin-top }`, the spacer must stand in for it too. */
	const CARD_MARGIN_TOP = 20;

	let {
		collapsedEl,
		composing = $bindable(false),
		slotRemoved = $bindable(false),
		slotHidden = $bindable(false),
		onRelayout,
		fallback = false,
		onPosted
	}: {
		/** The collapsed composer's masonry item, the morph's origin and landing spot. */
		collapsedEl: HTMLDivElement | null;
		/** True while the sharebox is open (the page dims). */
		composing?: boolean;
		/** Take the collapsed slot out of the masonry (display:none) so the feed re-flows. */
		slotRemoved?: boolean;
		/** Keep the slot in the masonry but invisible (the card is flying into it). */
		slotHidden?: boolean;
		/** Re-run the masonry layout after slots changed. */
		onRelayout?: () => void;
		/**
		 * The layout's page-less instance: opens only from the topbar Share,
		 * and only while no timeline composer is mounted (`composerHosts`).
		 */
		fallback?: boolean;
		/** A status was published, the timeline inserts it. */
		onPosted?: (status: Entity.Status) => void;
	} = $props();

	const currentUser = $derived($auth.currentUserAccount);

	type Phase = 'closed' | 'opening' | 'open' | 'closing';
	let phase = $state<Phase>('closed');
	/** How the current session was opened, only the card has a slot to fly back to. */
	let origin = $state<'card' | 'topbar'>('card');
	let wrapExpanded = $state(false);
	let cardVisible = $state(false);
	let flying = $state(false);
	let contentHidden = $state(false);
	let spacerHeight = $state<number | null>(null);
	/** Collapsed slot geometry relative to the masonry container, captured on open. */
	let slot = { dx: 0, dy: 0, width: 0, height: 0 };

	// Form state
	let statusText = $state('');
	let posting = $state(false);
	let error = $state<string | null>(null);

	// --- Audience ("To:") ---
	interface Audience {
		visibility: Entity.StatusVisibility;
		icon: string;
		label: string;
		desc: string;
	}
	const audiences = $derived<Audience[]>([
		{
			visibility: 'public',
			icon: 'public',
			label: $t(I18nTags.common.status_visibility_public),
			desc: $t(I18nTags.common.status_visibility_public_desc)
		},
		{
			visibility: 'unlisted',
			icon: 'lock_open',
			label: $t(I18nTags.common.status_visibility_unlisted),
			desc: $t(I18nTags.common.status_visibility_unlisted_desc)
		},
		{
			visibility: 'private',
			icon: 'group',
			label: $t(I18nTags.common.status_visibility_private),
			desc: $t(I18nTags.common.status_visibility_private_desc)
		},
		{
			visibility: 'direct',
			icon: 'alternate_email',
			label: $t(I18nTags.common.status_visibility_direct),
			desc: $t(I18nTags.common.status_visibility_direct_desc)
		}
	]);
	function defaultVisibility(): Entity.StatusVisibility {
		const pref = currentUser?.source?.privacy;
		return pref === 'unlisted' || pref === 'private' || pref === 'direct' ? pref : 'public';
	}
	let visibility = $state<Entity.StatusVisibility | null>(null);
	const audience = $derived(audiences.find((a) => a.visibility === visibility) ?? null);
	let audienceOpen = $state(false);
	let lists = $state<Entity.List[] | null>(null);

	async function openAudience() {
		audienceOpen = true;
		if (lists === null) {
			try {
				lists = await getLists();
			} catch {
				lists = [];
			}
		}
	}

	function pickAudience(v: Entity.StatusVisibility) {
		visibility = v;
		audienceOpen = false;
	}

	// --- Recipients (the 2013 design's "To:" field also let you type a
	// specific person's name directly into it ("+Name or email") rather
	// than only picking a circle). Independent of `visibility` by design
	// (confirmed): adding a recipient does not force Direct, the mention
	// still delivers/notifies under whatever audience is already picked.
	//
	// Matches the 2013 interaction, not a bolted-on extra box: typing
	// directly into the SAME "To:" field, right after the existing pills,
	// replaces the audience menu's contents with live account matches;
	// there is no separate nested search field. Trigger is `@` only (not
	// `+`): "allow both" meant both *places* you can mention someone (this
	// field, or typed straight into the post body), not two prefix
	// characters doing the same thing in one field.
	let recipients = $state<Entity.Account[]>([]);
	/** The "To:" field's live input value; typing `@…` here swaps the dropdown into search mode. */
	let toInput = $state('');
	let toInputEl = $state<HTMLInputElement | null>(null);
	let recipientResults = $state<Entity.Account[]>([]);
	let recipientSearching = $state(false);
	let recipientSearchToken = 0;

	/** Search mode is active once the field has a real `@query` in it (not just a bare `@`). */
	const searchingRecipients = $derived(/^@.+/.test(toInput.trim()));

	async function onToInput(): Promise<void> {
		if (!searchingRecipients) {
			recipientResults = [];
			recipientSearching = false;
			return;
		}
		const query = toInput;
		const token = ++recipientSearchToken;
		recipientSearching = true;
		let notAlreadyAdded: Entity.Account[] = [];
		try {
			const results = await searchAccounts(query);
			if (token !== recipientSearchToken) return; // a newer keystroke superseded this search
			notAlreadyAdded = results.filter((a) => !recipients.some((r) => r.id === a.id));
			// Text-only order first, instantly, then upgrade to relationship tier
			// + text (mutual > following > follower > everyone else, stacked with
			// the same Levenshtein scoring within each tier) once the batched
			// relationship lookup resolves, in place.
			recipientResults = rankAccountMatches(notAlreadyAdded, query);
		} catch {
			if (token === recipientSearchToken) recipientResults = [];
			return;
		} finally {
			if (token === recipientSearchToken) recipientSearching = false;
		}
		await tick();
		try {
			const rels = await getRelationships(notAlreadyAdded.map((a) => a.id));
			if (token !== recipientSearchToken) return;
			const relationships = new Map(rels.flatMap((r, i) => (r ? [[notAlreadyAdded[i]!.id, r] as const] : [])));
			recipientResults = rankAccountMatches(notAlreadyAdded, query, { relationships });
			await tick();
		} catch {
			// Relationship lookup is an enhancement; the text-only order above already stands.
		}
	}

	function addRecipient(account: Entity.Account): void {
		if (!recipients.some((r) => r.id === account.id)) recipients = [...recipients, account];
		toInput = '';
		recipientResults = [];
		toInputEl?.focus(); // stay in the field so adding several people is one continuous flow
	}

	function removeRecipient(account: Entity.Account): void {
		recipients = recipients.filter((r) => r.id !== account.id);
	}

	/** `@acct` for each recipient not already mentioned in the body, to prepend on submit. */
	function pendingRecipientMentions(): string {
		const existing = new Set((statusText.match(/@[\w.-]+(?:@[\w.-]+)?/g) ?? []).map((m) => m.toLowerCase()));
		const toAdd = recipients.map((r) => `@${r.acct}`).filter((m) => !existing.has(m.toLowerCase()));
		return toAdd.length ? toAdd.join(' ') + ' ' : '';
	}

	// --- Uploads (real, via POST /api/v2/media) ---
	interface Upload {
		key: number;
		file: File;
		preview: string;
		state: 'uploading' | 'done' | 'error';
		mediaId?: string;
	}
	let uploads = $state<Upload[]>([]);
	let uploadKey = 0;
	let dragging = $state(false);
	let fileInputEl = $state<HTMLInputElement | null>(null);

	const uploading = $derived(uploads.some((u) => u.state === 'uploading'));
	const mediaIds = $derived(uploads.filter((u) => u.state === 'done' && u.mediaId).map((u) => u.mediaId!));
	const canPost = $derived(
		!posting && !uploading && visibility !== null && (statusText.trim().length > 0 || mediaIds.length > 0)
	);
	const dirty = $derived(statusText.trim().length > 0 || uploads.length > 0);

	// Refs
	let expandedEl = $state<HTMLDivElement | null>(null);
	let overflowEl = $state<HTMLDivElement | null>(null);
	let textareaEl = $state<HTMLTextAreaElement | null>(null);

	// --- Flight (the one imperative bit: inline top/left/width during the FLIP) ---

	interface Rect {
		top: number;
		left: number;
		width: number;
		height?: number;
	}

	async function fly(
		el: HTMLElement,
		from: Rect,
		to: Rect,
		shadow: [string, string],
		border: [string, string]
	): Promise<void> {
		const withHeight = from.height !== undefined && to.height !== undefined;
		flying = true;
		await tick();
		el.style.top = `${to.top}px`;
		el.style.left = `${to.left}px`;
		el.style.width = `${to.width}px`;
		if (withHeight) el.style.height = `${to.height}px`;
		const frame = (r: Rect, s: string, b: string): Keyframe => ({
			top: `${r.top}px`,
			left: `${r.left}px`,
			width: `${r.width}px`,
			...(withHeight ? { height: `${r.height}px` } : {}),
			boxShadow: s,
			borderColor: b
		});
		const anim = el.animate([frame(from, shadow[0], border[0]), frame(to, shadow[1], border[1])], {
			duration: COMPOSER_MORPH_MS,
			easing: EASE_OUT
		});
		try {
			await anim.finished;
		} catch {
			// cancelled (e.g. component destroyed), fall through to cleanup
		}
		el.style.top = el.style.left = el.style.width = el.style.height = '';
		flying = false;
	}

	// --- Open from the collapsed feed card (the original's path) ---

	async function openFromCollapsed() {
		if (phase !== 'closed' || !collapsedEl || !expandedEl) return;
		const container = collapsedEl.parentElement;
		if (!container) return;
		origin = 'card';

		const start = collapsedEl.getBoundingClientRect();
		const c = container.getBoundingClientRect();
		slot = { dx: start.left - c.left, dy: start.top - c.top, width: start.width, height: start.height };

		phase = 'opening';
		visibility ??= defaultVisibility();
		composing = true;
		slotRemoved = true;
		cardVisible = true;
		wrapExpanded = true;
		await tick();
		onRelayout?.();

		if (!prefersReducedMotion()) {
			const end = expandedEl.getBoundingClientRect();
			spacerHeight = end.height + CARD_MARGIN_TOP;
			await fly(
				expandedEl,
				{ top: start.top, left: start.left, width: start.width },
				{ top: end.top, left: end.left, width: end.width },
				[COLLAPSED_SHADOW, EXPANDED_SHADOW],
				[cssVar('--border-color'), cssVar('--track')]
			);
			spacerHeight = null;
		}
		phase = 'open';
		textareaEl?.focus();
	}

	// --- Open from the topbar Share button (no origin card: grow in place) ---

	async function openFromTopbar() {
		if (phase !== 'closed') return;
		origin = 'topbar';
		phase = 'opening';
		visibility ??= defaultVisibility();
		composing = true;
		wrapExpanded = true;
		await tick();
		cardVisible = true;
		window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
		setTimeout(() => {
			phase = 'open';
			textareaEl?.focus();
		}, COMPOSER_MORPH_MS);
	}

	// --- Close: reverse morph back into the collapsed card ---

	async function close() {
		if (phase !== 'open' || !expandedEl) return;
		phase = 'closing';
		audienceOpen = false;

		const container = collapsedEl?.parentElement;
		if (origin === 'topbar' || !collapsedEl || !container || prefersReducedMotion()) {
			cardVisible = false;
			wrapExpanded = false;
			composing = false;
			slotRemoved = false;
			await tick();
			onRelayout?.();
			setTimeout(finishClose, origin === 'topbar' ? COMPOSER_MORPH_MS : 0);
			return;
		}

		const from = expandedEl.getBoundingClientRect();
		const c = container.getBoundingClientRect();
		// The wrapper collapses by the sharebox height, pulling the grid up with it.
		const collapseBy = overflowEl?.offsetHeight ?? from.height;
		const to: Rect = {
			top: c.top - collapseBy + slot.dy,
			left: c.left + slot.dx,
			width: slot.width,
			height: slot.height
		};

		spacerHeight = from.height + CARD_MARGIN_TOP;
		contentHidden = true;
		composing = false;
		slotRemoved = false;
		slotHidden = true;
		await tick();
		wrapExpanded = false;
		onRelayout?.();
		await fly(
			expandedEl,
			{ top: from.top, left: from.left, width: from.width, height: from.height },
			to,
			[EXPANDED_SHADOW, COLLAPSED_SHADOW],
			[cssVar('--track'), cssVar('--border-color')]
		);
		cardVisible = false;
		slotHidden = false;
		finishClose();
	}

	function finishClose() {
		spacerHeight = null;
		contentHidden = false;
		cardVisible = false;
		phase = 'closed';
		resetForm();
	}

	function resetForm() {
		statusText = '';
		error = null;
		visibility = null;
		recipients = [];
		toInput = '';
		recipientResults = [];
		for (const u of uploads) URL.revokeObjectURL(u.preview);
		uploads = [];
	}

	// --- Submit ---

	async function submit() {
		if (!canPost || !visibility) return;
		posting = true;
		error = null;
		try {
			const status = await postStatus({
				status: pendingRecipientMentions() + statusText,
				visibility,
				media_ids: mediaIds
			});
			onPosted?.(status);
			await close();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to post. Please try again.';
		} finally {
			posting = false;
		}
	}

	// --- Keyboard / outside click ---

	function onKeydown(e: KeyboardEvent) {
		if (phase !== 'open') return;
		if (e.key === 'Escape') {
			e.preventDefault();
			if (audienceOpen) audienceOpen = false;
			else void close();
		} else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			void submit();
		}
	}

	/** Clicking the dimmed page closes an untouched sharebox; a draft is never thrown away by a stray click. */
	function onPointerDown(e: PointerEvent) {
		const target = e.target as Node | null;
		if (phase !== 'open' || !expandedEl || !target) return;
		if (audienceOpen && !(target instanceof Element && target.closest('.to-field, .audience-menu'))) {
			audienceOpen = false;
		}
		if (expandedEl.contains(target) || dirty) return;
		if (target instanceof Element && target.closest('.share-btn')) return;
		void close();
	}

	// --- Drag-and-drop upload ---

	function hasFiles(e: DragEvent): boolean {
		return Array.from(e.dataTransfer?.types ?? []).includes('Files');
	}

	function onDragEnter(e: DragEvent) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dragging = true;
	}

	function onDragOver(e: DragEvent) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
	}

	function onDragLeave(e: DragEvent) {
		const target = e.currentTarget as HTMLElement | null;
		if (target && !target.contains(e.relatedTarget as Node)) dragging = false;
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		if (e.dataTransfer?.files.length) handleFiles(e.dataTransfer.files);
	}

	function handleFiles(files: FileList) {
		for (const file of Array.from(files)) {
			if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) continue;
			const upload: Upload = { key: uploadKey++, file, preview: URL.createObjectURL(file), state: 'uploading' };
			uploads = [...uploads, upload];
			void startUpload(upload.key);
		}
	}

	async function startUpload(key: number) {
		const upload = uploads.find((u) => u.key === key);
		if (!upload) return;
		try {
			const { id } = await uploadMedia(upload.file);
			uploads = uploads.map((u) => (u.key === key ? { ...u, state: 'done', mediaId: id } : u));
		} catch (err) {
			uploads = uploads.map((u) => (u.key === key ? { ...u, state: 'error' } : u));
			error = err instanceof Error ? err.message : 'Upload failed.';
		}
	}

	function removeUpload(key: number) {
		const u = uploads.find((x) => x.key === key);
		if (u) URL.revokeObjectURL(u.preview);
		uploads = uploads.filter((x) => x.key !== key);
	}

	function onFileInputChange(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files?.length) handleFiles(input.files);
		input.value = '';
	}

	// --- Store subscription ---

	$effect(() => {
		if (fallback) return;
		composerHosts.update((n) => n + 1);
		return () => composerHosts.update((n) => n - 1);
	});

	$effect(() => {
		if (!browser) return;
		const unsub = composerTrigger.subscribe((trigger) => {
			if (fallback && get(composerHosts) > 0) return;
			const draft = get(composerDraft);
			if (trigger && draft) {
				statusText = draft;
				composerDraft.set(null);
			}
			if (trigger === 'topbar-share' || (fallback && trigger)) void openFromTopbar();
			else if (trigger === 'collapsed-card' && !fallback) void openFromCollapsed();
			if (trigger) composerTrigger.set(null);
		});
		window.addEventListener('keydown', onKeydown);
		window.addEventListener('pointerdown', onPointerDown);
		return () => {
			unsub();
			window.removeEventListener('keydown', onKeydown);
			window.removeEventListener('pointerdown', onPointerDown);
		};
	});
</script>

<!-- Height wrapper: grid-template-rows 0fr → 1fr pushes the feed down smoothly -->
<div class="expanded-wrap" class:expanded={wrapExpanded}>
	<div class="expanded-overflow" class:settled={phase === 'open'} bind:this={overflowEl}>
		{#if spacerHeight !== null}
			<div class="flight-spacer" style:height="{spacerHeight}px"></div>
		{/if}
		<div
			bind:this={expandedEl}
			class="expanded-card"
			class:visible={cardVisible}
			class:flying
			class:content-hidden={contentHidden}
			class:topbar-open={origin === 'topbar'}
			role="dialog"
			aria-modal="false"
			aria-label="Compose a new post"
			aria-hidden={!cardVisible}
		>
			<div class="expanded-body">
				{#if currentUser}
					<img class="expanded-avatar" src={currentUser.avatar} alt="" />
				{:else}
					<div class="expanded-avatar expanded-avatar-placeholder">
						<span class="material-symbols-outlined">account_circle</span>
					</div>
				{/if}
				<div
					class="expanded-editor"
					class:dragging
					role="region"
					aria-label="Drop photos or videos here"
					ondragenter={onDragEnter}
					ondragover={onDragOver}
					ondragleave={onDragLeave}
					ondrop={onDrop}
				>
					<div class="expanded-textarea-wrap">
						<div class="expanded-tail"></div>
						<textarea
							class="expanded-textarea"
							name="status"
							aria-label={$t(I18nTags.statusCard.post_new_status_placeholder)}
							placeholder="Share what's new..."
							bind:value={statusText}
							bind:this={textareaEl}
							maxlength={STATUS_MAX_LENGTH}
						></textarea>
					</div>

					{#if uploads.length > 0}
						<!-- slide = the sharebox grows with the media area instead of jumping -->
						<div class="media-area" class:multi={uploads.length > 1} transition:slide={{ duration: 300, easing: cubicOut }}>
							{#each uploads as upload (upload.key)}
								<div class="media-tile" class:done={upload.state === 'done'} class:failed={upload.state === 'error'}>
									{#if upload.file.type.startsWith('video/')}
										<!-- svelte-ignore a11y_media_has_caption -->
										<video class="media-img" src={upload.preview} muted></video>
									{:else}
										<img class="media-img" src={upload.preview} alt={upload.file.name} />
									{/if}
									{#if upload.state === 'uploading'}
										<div class="media-progress"><div class="media-progress-bar"></div></div>
									{/if}
									<button
										class="media-remove"
										type="button"
										onclick={() => removeUpload(upload.key)}
										aria-label="Remove {upload.file.name}"
									>
										<span class="material-symbols-outlined">close</span>
									</button>
								</div>
							{/each}
						</div>
					{/if}

					<input
						bind:this={fileInputEl}
						type="file"
						name="media"
						accept="image/*,video/*"
						multiple
						class="file-input-hidden"
						aria-label="Attach photos or videos"
						tabindex="-1"
						onchange={onFileInputChange}
					/>
					<div class="expanded-attach">
						{#if uploads.length > 0}
							<span class="attach-label">Add photos:</span>
							<button class="attach-btn boxed" type="button" onclick={() => fileInputEl?.click()}>
								Upload from computer
							</button>
						{:else}
							<span class="attach-label">Attach:</span>
							<button class="attach-btn" type="button" onclick={() => fileInputEl?.click()}>
								<!-- Decorative option colours, not roles: the four attach choices keep
								their fixed identities, and the two unavailable ones read as disabled
								through `.attach-btn:disabled` opacity, not through a greyed hue. -->
								<span class="material-symbols-outlined" style="color:#4285f4">photo_camera</span> Photos
							</button>
							<button class="attach-btn" type="button" onclick={() => fileInputEl?.click()}>
								<span class="material-symbols-outlined" style="color:#ea4335">videocam</span> Video
							</button>
							<button class="attach-btn" type="button" disabled title="Link previews come from the pasted URL">
								<span class="material-symbols-outlined" style="color:#fbbc04">link</span> Link
							</button>
							<button class="attach-btn" type="button" disabled title="Events need a Mobilizon server">
								<span class="material-symbols-outlined" style="color:#34a853">calendar_month</span> Event
							</button>
						{/if}
					</div>

					{#if dragging}
						<div class="drop-hint">Drop photos, videos, or links here to share</div>
					{/if}

					<div class="expanded-to">
						<span class="to-label">To:</span>
						<div class="to-anchor">
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div class="to-field" onclick={() => toInputEl?.focus()}>
								{#if audience}
									<span class="to-pill" title={audience.desc}>
										<span class="material-symbols-outlined">{audience.icon}</span>
										{audience.label}
										<button
											class="to-pill-x"
											type="button"
											aria-label="Remove {audience.label}"
											onclick={(e) => {
												e.stopPropagation();
												visibility = null;
												void openAudience();
											}}
										>
											<span class="material-symbols-outlined">cancel</span>
										</button>
									</span>
								{/if}
								{#each recipients as recipient (recipient.id)}
									<span class="to-pill to-pill-person" title={recipient.acct}>
										<img class="to-pill-avatar" src={recipient.avatar} alt="" loading="lazy" />
										{recipient.display_name || recipient.username}
										<button
											class="to-pill-x"
											type="button"
											aria-label="Remove {recipient.acct}"
											onclick={(e) => {
												e.stopPropagation();
												removeRecipient(recipient);
											}}
										>
											<span class="material-symbols-outlined">cancel</span>
										</button>
									</span>
								{/each}
								<input
									bind:this={toInputEl}
									class="to-input"
									type="text"
									name="audience"
									bind:value={toInput}
									oninput={onToInput}
									onfocus={() => void openAudience()}
									placeholder={audience || recipients.length > 0 ? '' : '+ Choose who can see this'}
									aria-label="Audience, or type @ to add a person"
									onkeydown={(e) => {
										if (e.key === 'Escape') {
											e.preventDefault();
											e.stopPropagation();
											audienceOpen = false;
											toInputEl?.blur();
										} else if (e.key === 'Enter' && searchingRecipients && recipientResults[0]) {
											e.preventDefault();
											addRecipient(recipientResults[0]);
										}
									}}
								/>
								<span class="material-symbols-outlined to-caret">arrow_drop_down</span>
							</div>
							{#if audienceOpen}
								<ul
									class="audience-menu"
									role="listbox"
									aria-label="Audience"
								>
									{#if searchingRecipients}
										{#each recipientResults as result (result.id)}
											<li>
												<button
													class="audience-item"
													type="button"
													role="option"
													aria-selected="false"
													onclick={() => addRecipient(result)}
												>
													<img class="audience-avatar" src={result.avatar} alt="" loading="lazy" />
													<span class="audience-label">{result.display_name || result.username}</span>
													<span class="audience-desc">@{result.acct}</span>
												</button>
											</li>
										{:else}
											<li class="audience-empty-hint">{recipientSearching ? 'Searching…' : 'No matching accounts'}</li>
										{/each}
									{:else}
										{#each audiences.filter((a) => a.visibility !== visibility) as a (a.visibility)}
											<li>
												<button class="audience-item" type="button" role="option" aria-selected="false" onclick={() => pickAudience(a.visibility)}>
													<span class="material-symbols-outlined">{a.icon}</span>
													<span class="audience-label">{a.label}</span>
													<span class="audience-desc">{a.desc}</span>
												</button>
											</li>
										{/each}
										{#if lists && lists.length > 0}
											<li class="audience-divider" role="separator"></li>
											{#each lists as list (list.id)}
												<!-- Grey, not hidden: Mastodon has no post-to-list audience -->
												<li>
													<button
														class="audience-item"
														type="button"
														role="option"
														aria-selected="false"
														aria-disabled="true"
														disabled
														title="Your server can't limit a post to one list"
													>
														<span class="material-symbols-outlined">radio_button_unchecked</span>
														<span class="audience-label">{list.title}</span>
													</button>
												</li>
											{/each}
										{/if}
									{/if}
								</ul>
							{/if}
						</div>
					</div>
				</div>
			</div>
			<div class="expanded-footer">
				<button
					class="share-btn-submit primary-action composer-submit-bg-color"
					type="button"
					disabled={!canPost}
					onclick={() => void submit()}
				>
					{posting ? 'Posting...' : 'Share'}
				</button>
				<button class="cancel-btn secondary-action" type="button" onclick={() => void close()}>Cancel</button>
				{#if error}
					<span class="compose-error">{error}</span>
				{/if}
			</div>
		</div>
	</div>
</div>

<style>
	/* --- Wrapper: height animation (content height = card, or the flight spacer) --- */
	.expanded-wrap {
		display: grid;
		grid-template-rows: 0fr;
		transition: grid-template-rows 420ms cubic-bezier(0.2, 0, 0, 1);
	}
	.expanded-wrap.expanded {
		grid-template-rows: 1fr;
	}
	/* overflow:hidden is what makes 0fr clip; the fixed-position flight escapes it anyway */
	.expanded-overflow {
		overflow: hidden;
		min-height: 0;
	}
	/* At rest, let the big shadow show instead of being clipped by the wrapper */
	.expanded-overflow.settled {
		overflow: visible;
	}

	.expanded-card {
		max-width: 720px;
		/* top margin = the gap under the menubar; counted inside the wrapper height */
		margin: 20px auto 0;
		background: var(--card-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		position: relative;
		z-index: 60;
		opacity: 0;
		visibility: hidden;
	}
	.expanded-card.visible {
		opacity: 1;
		visibility: visible;
	}
	/* Topbar open has no origin card: a short grow-in instead of the morph */
	.expanded-card.topbar-open {
		transform: scale(0.97);
		transition:
			opacity var(--motion-fast) var(--ease-out),
			transform 420ms cubic-bezier(0.2, 0, 0, 1),
			visibility 0s var(--motion-fast);
	}
	.expanded-card.topbar-open.visible {
		transform: scale(1);
		transition:
			opacity var(--motion-fast) var(--ease-out),
			transform 420ms cubic-bezier(0.2, 0, 0, 1),
			visibility 0s;
	}
	/* The flight: fixed so the overflow wrapper can't clip it; top/left/width come from WAAPI */
	.expanded-card.flying {
		position: fixed;
		margin: 0;
		max-width: none;
		overflow: hidden;
		will-change: top, left, width, height;
	}
	/* Reverse morph: the content fades first, a blank card shrinks into the slot */
	.expanded-body,
	.expanded-footer {
		transition: opacity var(--motion-fast) var(--ease-out);
	}
	.content-hidden .expanded-body,
	.content-hidden .expanded-footer {
		opacity: 0;
	}

	.expanded-body {
		display: flex;
		gap: 16px;
		padding: 20px;
	}
	.expanded-avatar {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.expanded-avatar-placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--topbar-bg);
		color: var(--secondary-text);
	}

	.expanded-editor {
		position: relative;
		flex: 1;
		min-width: 0;
		/* Transparent frame so the yellow drag frame doesn't shift the layout */
		outline: 2px solid transparent;
		outline-offset: 6px;
	}
	/* Drag-over: yellow frame around the whole editor */
	.expanded-editor.dragging {
		outline-color: var(--warning);
	}
	.drop-hint {
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		background: color-mix(in srgb, var(--warning) 22%, var(--dialog-bg));
		border: 1px solid var(--warning);
		color: var(--text);
		font-size: var(--type-small-size);
		font-weight: 400;
		padding: 4px 12px;
		border-radius: 2px;
		white-space: nowrap;
		pointer-events: none;
		z-index: 10;
	}

	.expanded-textarea-wrap {
		position: relative;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
	}
	.expanded-tail {
		position: absolute;
		left: -8px;
		top: 16px;
		width: 14px;
		height: 14px;
		background: var(--dialog-bg);
		border-left: 1px solid var(--track);
		border-bottom: 1px solid var(--track);
		transform: rotate(45deg);
	}
	.expanded-textarea {
		display: block;
		width: 100%;
		min-height: 70px;
		border: none;
		padding: 12px 14px;
		background: transparent;
		color: var(--text);
		font-size: var(--type-button-size);
		line-height: 1.4;
		resize: none;
		outline: none;
		position: relative;
	}

	/* --- Media area: grey box + centered progress, then the photo fades in --- */
	.media-area {
		display: grid;
		grid-template-columns: 1fr;
		gap: 8px;
		margin-top: 12px;
	}
	.media-area.multi {
		grid-template-columns: 1fr 1fr;
	}
	.media-tile {
		position: relative;
		height: 220px;
		background: var(--background);
		border-radius: 2px;
		overflow: hidden;
	}
	.media-area.multi .media-tile {
		height: 140px;
	}
	.media-img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		opacity: 0;
		transition: opacity var(--motion-fast) var(--ease-out);
	}
	.media-tile.done .media-img {
		opacity: 1;
	}
	.media-tile.failed {
		outline: 2px solid var(--error);
	}
	.media-progress {
		position: absolute;
		left: 35%;
		right: 35%;
		top: 50%;
		height: 4px;
		background: var(--track);
		overflow: hidden;
	}
	/* The API reports no progress: ease toward 90% and let completion finish it */
	.media-progress-bar {
		height: 100%;
		width: 0;
		background: var(--secondary);
		animation: upload-progress 2.4s cubic-bezier(0.2, 0, 0, 1) forwards;
	}
	@keyframes upload-progress {
		to {
			width: 90%;
		}
	}
	.media-remove {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		border: none;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
	}
	.media-remove .material-symbols-outlined {
		font-size: var(--icon-inline);
	}

	.file-input-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.expanded-attach {
		display: flex;
		align-items: center;
		gap: 20px;
		margin-top: 16px;
		font-size: var(--type-button-size);
	}
	.attach-label {
		font-weight: 400;
		color: var(--text);
	}
	.attach-btn {
		display: flex;
		align-items: center;
		gap: 4px;
		border: none;
		background: none;
		cursor: pointer;
		color: var(--secondary-text);
		font-size: var(--type-button-size);
		padding: 4px 0;
	}
	.attach-btn:hover:not(:disabled) {
		color: var(--primary);
	}
	.attach-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.attach-btn.boxed {
		border: 1px solid var(--track);
		background: var(--dialog-bg);
		padding: 4px 12px;
		border-radius: 2px;
		font-size: var(--type-button-size);
		font-weight: 600;
	}

	/* --- Audience --- */
	.expanded-to {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-top: 16px;
		font-size: var(--type-button-size);
	}
	.to-label {
		font-weight: 400;
		color: var(--text);
	}
	.to-anchor {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	.to-field {
		display: flex;
		align-items: center;
		gap: 8px;
		border: 1px solid var(--track);
		border-radius: 2px;
		padding: 3px 4px 3px 6px;
		background: var(--dialog-bg);
		min-height: 32px;
		cursor: text;
	}
	.to-field:focus-visible {
		outline: 2px solid var(--secondary);
	}
	.to-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background: var(--secondary);
		color: var(--alternate-text);
		border-radius: 999px;
		padding: 2px 4px 2px 8px;
		font-size: var(--type-small-size);
		font-weight: 400;
	}
	.to-pill .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.to-pill-x {
		display: flex;
		border: none;
		background: none;
		color: var(--alternate-text);
		cursor: pointer;
		padding: 0;
		opacity: 0.85;
	}
	.to-pill-x:hover {
		opacity: 1;
	}
	.to-input {
		flex: 1;
		min-width: 60px;
		border: none;
		outline: none;
		background: none;
		font-family: inherit;
		font-size: var(--type-button-size);
		color: var(--text);
	}
	.to-input::placeholder {
		color: var(--secondary-text);
	}
	.to-caret {
		margin-left: auto;
		color: var(--secondary-text);
		font-size: var(--icon-nav);
	}
	.audience-menu {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		z-index: 70;
		margin: 0;
		padding: 4px 0;
		list-style: none;
		background: var(--card-bg);
		border: 1px solid var(--track);
		border-top: none;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
		max-height: 220px;
		overflow-y: auto;
		/* Settles down out of the "To" field over the 130ms menu step;
		   the declared entrance leaves no lifecycle code in the component. */
		transform-origin: top center;
		transition:
			opacity var(--motion-menu) var(--ease-out),
			transform var(--motion-menu) var(--ease-out);
	}
	@starting-style {
		.audience-menu {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.audience-item {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 6px 12px;
		border: none;
		background: none;
		text-align: left;
		cursor: pointer;
		font-size: var(--type-body-size);
		color: var(--text);
	}
	.audience-item:hover:not(:disabled) {
		background: var(--surface-hover);
	}
	.audience-item:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.audience-item .material-symbols-outlined {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.audience-avatar {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.audience-desc {
		margin-left: auto;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.audience-divider {
		height: 1px;
		background: var(--border-color);
		margin: 4px 0;
	}
	.to-pill-person {
		background: var(--secondary-text);
	}
	.to-pill-avatar {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.audience-empty-hint {
		padding: 8px 12px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}

	/* --- Footer bar --- */
	.expanded-footer {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 20px;
		background: var(--background);
		border-top: 1px solid var(--track);
	}
	/* The submit/cancel pair takes the shared button box (`.primary-action` /
	   `.secondary-action`); only the composer's fill role is decided here. */
	.compose-error {
		font-size: var(--type-body-size);
		color: var(--error);
		margin-left: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.expanded-wrap,
		.expanded-card.topbar-open,
		.media-img {
			transition: none;
		}
	}
</style>
