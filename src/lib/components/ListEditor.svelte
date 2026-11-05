<script lang="ts">
	import { browser } from '$app/environment';
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { addAccountsToList, createList } from '$lib/api';
	import { loadMyFollowing } from '$lib/stores/connections';
	import { setLists } from '$lib/stores/lists';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { BIRTH, CIRCLE_GROW_SCALE, DROP, EASE_OUT, MENU_MS, prefersReducedMotion } from '$lib/motion';
	// The circle's hue is its identity, so the palette is shared, never local.
	import { listColorOf } from '$lib/listPalette';

	/**
	 * ListEditor: the circle editor from the 2013 "About circles" walkthrough.
	 *
	 * - Click a person to toggle selection (blue name panel).
	 * - Drag: every selected card leaves a pale ghost behind and a COPY flies
	 *   to the pointer; the copies trail the grabbed card and fold into one
	 *   stack with a dark count badge. (Here copies are right: the originals
	 *   visibly stay in the grid.)
	 * - Hovering a circle grows it ×1.45 around its centre; the label does not
	 *   scale (only the background layer does).
	 * - Drop: avatars enter at 10 o'clock and orbit counter-clockwise inside the
	 *   rim to their slots, a green "+N" rises onto the rim, fades, and the
	 *   circle snaps back showing the new count.
	 * - A newly created circle grows, holds so the eye finds it, and shrinks.
	 */

	let {
		lists = $bindable([]),
		membersByList = $bindable({})
	}: {
		lists?: Entity.List[];
		membersByList?: Record<string, Entity.Account[]>;
	} = $props();

	/** Pixels the pointer must travel before a press becomes a drag. */
	const DRAG_THRESHOLD = 5;
	/** Follow lag of the trailing copies (ms time-constant), they fold in ~0.45s. */
	const FOLLOW_TAU = 90;
	/** Offset between cards in the folded stack, and how many stay visible. */
	const STACK_STEP = 4;
	const STACK_VISIBLE = 3;
	const MAX_ORBIT_AVATARS = 8;

	const currentUser = $derived($auth.currentUserAccount);

	let people = $state<Entity.Account[]>([]);
	let loadingPeople = $state(false);
	let error = $state<string | null>(null);
	let selected = $state<Set<string>>(new Set());

	let rootEl = $state<HTMLElement | null>(null);

	// --- Drag state ---
	interface Flyer {
		id: string;
		el: HTMLElement;
		x: number;
		y: number;
		depth: number;
	}
	let dragIds = $state<string[]>([]);
	let hoverTarget = $state<string | null>(null); // circle id, or '__create'
	let flyers: Flyer[] = [];
	let press: { id: string; x: number; y: number; pointerId: number } | null = null;
	let grabOffset = { x: 0, y: 0 };
	let pointer = { x: 0, y: 0 };
	let raf = 0;
	let lastFrame = 0;
	let dragStartedAt = 0;
	/** The count badge shows once the stack has folded (or after this long, whichever first). */
	const BADGE_AFTER_MS = 300;
	let badgeEl: HTMLElement | null = null;
	/** Swallow the click that follows a drag's pointerup. */
	let suppressClick = false;

	// --- Drop / birth choreography state ---
	interface DropRun {
		circleId: string;
		avatars: Entity.Account[];
		added: number;
	}
	let dropRun = $state<DropRun | null>(null);
	let bornId = $state<string | null>(null);

	// --- Create dialog ---
	let dialogOpen = $state(false);
	let dialogName = $state('');
	let dialogIds = $state<string[]>([]);
	let dialogBusy = $state(false);
	let dialogOrigin = $state('50% 50%');
	let createCircleEl = $state<HTMLElement | null>(null);

	const colorOf = (id: string) => listColorOf(lists, id);
	const countOf = (id: string) => (membersByList[id] ?? []).length;

	$effect(() => {
		if (!browser || !currentUser) return;
		let cancelled = false;
		loadingPeople = true;
		loadMyFollowing()
			.then((list) => {
				if (!cancelled) people = list;
			})
			.catch((err: unknown) => {
				if (!cancelled) error = err instanceof Error ? err.message : String(err);
			})
			.finally(() => {
				if (!cancelled) loadingPeople = false;
			});
		return () => {
			cancelled = true;
		};
	});

	// --- Selection (click toggles) ---

	function toggle(id: string) {
		if (suppressClick) {
			suppressClick = false;
			return;
		}
		const next = new Set(selected);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		selected = next;
	}

	// --- Pointer drag ---

	function onPointerDown(e: PointerEvent, id: string) {
		if (e.button !== 0 || dragIds.length) return;
		press = { id, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', cancelDrag);
	}

	function onPointerMove(e: PointerEvent) {
		pointer = { x: e.clientX, y: e.clientY };
		if (press && !dragIds.length) {
			if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
			startDrag(press.id);
		}
		if (dragIds.length) {
			e.preventDefault();
			hoverTarget = hitTest(e.clientX, e.clientY);
		}
	}

	function startDrag(grabbedId: string) {
		if (!rootEl) return;
		// Dragging an unselected card drags just that card.
		const ids = selected.has(grabbedId) ? [...selected] : [grabbedId];
		if (!selected.has(grabbedId)) selected = new Set([grabbedId]);
		// Grabbed card last → it ends on top of the stack.
		const ordered = [...ids.filter((id) => id !== grabbedId), grabbedId];

		flyers = [];
		ordered.forEach((id, i) => {
			const card = rootEl!.querySelector<HTMLElement>(`[data-person-id="${CSS.escape(id)}"]`);
			if (!card) return;
			const rect = card.getBoundingClientRect();
			if (id === grabbedId) grabOffset = { x: press!.x - rect.left, y: press!.y - rect.top };
			const el = card.cloneNode(true) as HTMLElement;
			el.classList.add('flyer', 'selected');
			el.removeAttribute('data-person-id');
			el.style.width = `${rect.width}px`;
			el.style.height = `${rect.height}px`;
			el.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
			rootEl!.appendChild(el);
			flyers.push({ id, el, x: rect.left, y: rect.top, depth: ordered.length - 1 - i });
		});

		if (ordered.length > 1) {
			const top = flyers[flyers.length - 1].el;
			badgeEl = document.createElement('span');
			badgeEl.className = 'stack-badge';
			badgeEl.textContent = String(ordered.length);
			top.appendChild(badgeEl);
		}

		dragIds = ordered;
		document.body.classList.add('circle-dragging');
		lastFrame = dragStartedAt = performance.now();
		raf = requestAnimationFrame(step);
	}

	/** One frame of the gather: the grabbed copy tracks the pointer, the rest ease after it. */
	function step(now: number) {
		const dt = Math.min(64, now - lastFrame);
		lastFrame = now;
		const k = prefersReducedMotion() ? 1 : 1 - Math.exp(-dt / FOLLOW_TAU);
		const baseX = pointer.x - grabOffset.x;
		const baseY = pointer.y - grabOffset.y;
		let folded = true;
		for (const f of flyers) {
			const d = Math.min(f.depth, STACK_VISIBLE);
			const tx = baseX - d * STACK_STEP;
			const ty = baseY + d * STACK_STEP;
			if (f.depth === 0) {
				f.x = tx;
				f.y = ty;
			} else {
				f.x += (tx - f.x) * k;
				f.y += (ty - f.y) * k;
				if (Math.hypot(tx - f.x, ty - f.y) > 2) folded = false;
			}
			f.el.style.transform = `translate(${f.x}px, ${f.y}px)`;
			// Cards deeper than the visible stack vanish once they've arrived.
			f.el.style.opacity = f.depth > STACK_VISIBLE && Math.hypot(tx - f.x, ty - f.y) < 8 ? '0' : '';
		}
		badgeEl?.classList.toggle('shown', folded || now - dragStartedAt > BADGE_AFTER_MS);
		raf = requestAnimationFrame(step);
	}

	function hitTest(x: number, y: number): string | null {
		if (!rootEl) return null;
		for (const el of rootEl.querySelectorAll<HTMLElement>('[data-circle-target]')) {
			const r = el.getBoundingClientRect();
			const radius = (r.width / 2) * (hoverTarget === el.dataset.circleTarget ? CIRCLE_GROW_SCALE : 1);
			if (Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) <= radius) {
				return el.dataset.circleTarget ?? null;
			}
		}
		return null;
	}

	function onPointerUp() {
		const ids = dragIds;
		const target = hoverTarget;
		removeListeners();
		press = null;
		if (!ids.length) return;
		suppressClick = true;
		// The click event (if any) fires right after pointerup; reset afterwards.
		setTimeout(() => (suppressClick = false), 0);

		if (target === '__create') {
			endDrag(true);
			void openDialog(ids);
		} else if (target) {
			endDrag(true);
			void runDrop(target, ids);
		} else {
			void flyHome();
		}
	}

	/** Dropped on nothing: the copies glide back into their ghosts, then vanish. */
	async function flyHome() {
		const reduced = prefersReducedMotion();
		cancelAnimationFrame(raf);
		await Promise.all(
			flyers.map((f) => {
				const card = rootEl?.querySelector<HTMLElement>(`[data-person-id="${CSS.escape(f.id)}"]`);
				if (!card || reduced) return Promise.resolve();
				const r = card.getBoundingClientRect();
				return f.el
					.animate([{ transform: f.el.style.transform }, { transform: `translate(${r.left}px, ${r.top}px)` }], {
						duration: 250,
						easing: EASE_OUT,
						fill: 'forwards'
					})
					.finished.catch(() => {});
			})
		);
		endDrag(false);
	}

	function cancelDrag() {
		removeListeners();
		press = null;
		if (dragIds.length) void flyHome();
	}

	function endDrag(clearSelection: boolean) {
		cancelAnimationFrame(raf);
		for (const f of flyers) f.el.remove();
		flyers = [];
		badgeEl = null;
		dragIds = [];
		hoverTarget = null;
		document.body.classList.remove('circle-dragging');
		if (clearSelection) selected = new Set();
	}

	function removeListeners() {
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', cancelDrag);
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		if (dragIds.length) cancelDrag();
		else if (dialogOpen && !dialogBusy) dialogOpen = false;
	}

	$effect(() => {
		if (!browser) return;
		window.addEventListener('keydown', onKeydown);
		return () => {
			window.removeEventListener('keydown', onKeydown);
			removeListeners();
			endDrag(false);
		};
	});

	// --- Drop choreography ---

	async function runDrop(circleId: string, ids: string[]) {
		const circle = lists.find((c) => c.id === circleId);
		if (!circle) return;
		const already = new Set((membersByList[circleId] ?? []).map((a) => a.id));
		const newIds = ids.filter((id) => !already.has(id));
		const accounts = newIds
			.map((id) => people.find((p) => p.id === id))
			.filter((a): a is Entity.Account => Boolean(a));
		if (!accounts.length) return;

		// Fire the request now; the animation plays while it is in flight.
		const request = addAccountsToList(circleId, newIds);

		if (!prefersReducedMotion()) {
			dropRun = { circleId, avatars: accounts.slice(0, MAX_ORBIT_AVATARS), added: accounts.length };
			await new Promise((r) => setTimeout(r, DROP.shrinkAt));
		}
		try {
			await request;
			membersByList = { ...membersByList, [circleId]: [...(membersByList[circleId] ?? []), ...accounts] };
		} catch {
			error = translateCurrent(I18nTags.lists.editor_could_not_add, { title: circle.title });
		}
		if (dropRun?.circleId === circleId) dropRun = null;
	}

	/** Slot angle for the i-th orbiting avatar (0° = 3 o'clock, negative = counter-clockwise). */
	const slotAngle = (i: number) => -70 + i * DROP.slotSpacingDeg;

	// --- Create dialog ---

	async function openDialog(ids: string[] = []) {
		dialogIds = ids;
		dialogName = '';
		if (createCircleEl) {
			const r = createCircleEl.getBoundingClientRect();
			dialogOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
		}
		dialogOpen = true;
		await tick();
		rootEl?.querySelector<HTMLInputElement>('.dialog-name')?.focus();
	}

	async function createFromDialog() {
		const title = dialogName.trim();
		if (!title || dialogBusy) return;
		dialogBusy = true;
		error = null;
		try {
			const list = await createList(title);
			const accounts = dialogIds
				.map((id) => people.find((p) => p.id === id))
				.filter((a): a is Entity.Account => Boolean(a));
			if (accounts.length) await addAccountsToList(list.id, accounts.map((a) => a.id));
			lists = [...lists, list];
			// The "+" disc is the only create path on /lists, so the shared
			// store is synced here: the shell's circle tabs must gain the new list
			// without a reload, exactly as the removed form did.
			setLists(lists);
			membersByList = { ...membersByList, [list.id]: accounts };
			dialogOpen = false;
			selected = new Set();
			bornId = list.id;
			setTimeout(
				() => {
					if (bornId === list.id) bornId = null;
				},
				300 + BIRTH.growMs + BIRTH.holdMs + BIRTH.shrinkMs
			);
		} catch (err) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_create);
		} finally {
			dialogBusy = false;
		}
	}
</script>

<section
	class="circle-editor card-surface"
	bind:this={rootEl}
	style:--grow={CIRCLE_GROW_SCALE}
	style:--ease={EASE_OUT}
	style:--birth-total="{300 + BIRTH.growMs + BIRTH.holdMs + BIRTH.shrinkMs}ms"
	style:--orbit-ms="{DROP.orbitMs}ms"
	style:--badge-at="{DROP.badgeInAt}ms"
	style:--badge-total="{DROP.badgeOutAt + DROP.badgeOutMs - DROP.badgeInAt}ms"
>
	<header class="editor-head">
		<h2 class="editor-title">{$t(I18nTags.lists.editor_people)}</h2>
		{#if selected.size > 0}
			<span class="editor-count">{$t(I18nTags.lists.editor_selected, { count: selected.size })}</span>
		{/if}
	</header>

	{#if loadingPeople}
		<p class="editor-hint">{$t(I18nTags.lists.editor_loading_people)}</p>
	{:else if people.length === 0}
		<p class="editor-hint">{$t(I18nTags.lists.editor_no_following)}</p>
	{:else}
		<div class="people-grid">
			{#each people as person (person.id)}
				<button
					type="button"
					class="person-card"
					class:selected={selected.has(person.id)}
					class:ghosted={dragIds.includes(person.id)}
					data-person-id={person.id}
					aria-pressed={selected.has(person.id)}
					onpointerdown={(e) => onPointerDown(e, person.id)}
					onclick={() => toggle(person.id)}
				>
					<img class="person-avatar" src={person.avatar} alt="" draggable="false" />
					<span class="person-name">{person.display_name || person.username}</span>
				</button>
			{/each}
		</div>
	{/if}

	{#if error}
		<p class="editor-hint error">{error}</p>
	{/if}

	<div class="circles-tray">
		<p class="editor-hint tray-hint">
			{$t(I18nTags.lists.editor_hint)}
			<span class="material-symbols-outlined">group_add</span>
		</p>
		<div class="circles-row">
			<div class="circle-slot">
				<button
					type="button"
					class="circle create-circle"
					class:grown={hoverTarget === '__create'}
					data-circle-target="__create"
					bind:this={createCircleEl}
					onclick={() => void openDialog([...selected])}
					aria-label={$t(I18nTags.lists.dropHere)}
				>
					<span class="circle-bg"></span>
					<span class="circle-label create-plus material-symbols-outlined">add</span>
					<span class="circle-label create-text">{$t(I18nTags.lists.dropHere)}</span>
				</button>
			</div>

			{#each lists as circle (circle.id)}
				{@const run = dropRun?.circleId === circle.id ? dropRun : null}
				<div class="circle-slot">
					<a
						class="circle"
						class:grown={hoverTarget === circle.id || run !== null}
						class:birth={bornId === circle.id}
						href="/lists/{encodeURIComponent(circle.id)}/manage"
						data-circle-target={circle.id}
						style:--c={colorOf(circle.id)}
						draggable="false"
					>
						<span class="circle-bg"></span>
						<span class="circle-label">
							<span class="circle-title">{circle.title}</span>
							<span class="circle-count">{countOf(circle.id)}</span>
						</span>
						{#if run}
							<span class="orbit" aria-hidden="true">
								{#each run.avatars as account, i (account.id)}
									<span
										class="orbit-arm"
										style:--to="{slotAngle(i)}deg"
										style:--delay="{i * DROP.orbitStaggerMs}ms"
									>
										<img class="orbit-avatar" src={account.avatar} alt="" />
									</span>
								{/each}
								<span class="plus-badge">+{run.added}</span>
							</span>
						{/if}
					</a>
				</div>
			{/each}
		</div>
	</div>

	{#if dialogOpen}
		<div
			class="dialog-scrim"
			role="presentation"
			in:fade={{ duration: MENU_MS }}
			out:fade={{ duration: 0 }}
			onclick={(e) => {
				if (e.target === e.currentTarget && !dialogBusy) dialogOpen = false;
			}}
		>
			<div
				class="dialog"
				role="dialog"
				aria-modal="true"
				aria-label={$t(I18nTags.lists.create_dialog_title)}
				style:transform-origin={dialogOrigin}
			>
				<input
					class="dialog-name"
					type="text"
					name="list_name"
					aria-label={$t(I18nTags.lists.listName)}
					placeholder={$t(I18nTags.lists.listName)}
					bind:value={dialogName}
					onkeydown={(e) => {
						if (e.key === 'Enter') void createFromDialog();
					}}
				/>
				<div class="dialog-people">
					{#each dialogIds as id (id)}
						{@const p = people.find((x) => x.id === id)}
						{#if p}
							<span class="dialog-chip"><img src={p.avatar} alt="" />{p.display_name || p.username}</span>
						{/if}
					{:else}
						<span class="editor-hint">{$t(I18nTags.lists.no_members)}</span>
					{/each}
				</div>
				<footer class="dialog-foot">
					<button
						class="dialog-create"
						type="button"
						disabled={!dialogName.trim() || dialogBusy}
						onclick={() => void createFromDialog()}
					>
						{dialogIds.length
							? $t(I18nTags.lists.create_with_people, { count: dialogIds.length })
							: $t(I18nTags.lists.create_empty)}
					</button>
					<button class="dialog-cancel" type="button" disabled={dialogBusy} onclick={() => (dialogOpen = false)}>
						{$t(I18nTags.common.cancel)}
					</button>
				</footer>
			</div>
		</div>
	{/if}
</section>

<style>
	/* `.card-surface` owns hairline/radius/fill/rest shadow; the editor
	   keeps its own rhythm, clipping and the birth/orbit animation seams. */
	.circle-editor {
		margin-bottom: 24px;
		overflow: hidden;
	}
	.editor-head {
		display: flex;
		align-items: baseline;
		gap: 12px;
		padding: 12px 16px;
		border-bottom: 1px solid var(--border-color);
	}
	.editor-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
	}
	.editor-count {
		font-size: var(--type-meta-size);
		color: var(--primary);
		font-weight: 400;
	}
	.editor-hint {
		margin: 12px 16px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.editor-hint.error {
		color: var(--error);
	}

	/* --- People grid (6 columns of avatar + name tiles) --- */
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 12px;
		padding: 16px;
		background: var(--input-bg);
	}
	.person-card {
		display: flex;
		align-items: center;
		height: 56px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 2px;
		background: var(--dialog-bg);
		cursor: grab;
		user-select: none;
		touch-action: pan-y;
		text-align: left;
		font-family: inherit;
		overflow: hidden;
	}
	/* Hover: a grey frame + lift, no motion */
	.person-card:hover {
		border-color: var(--track);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
	}
	.person-card:focus-visible {
		outline: 2px solid var(--secondary);
	}
	.person-avatar {
		width: 56px;
		height: 56px;
		object-fit: cover;
		flex-shrink: 0;
		pointer-events: none;
	}
	.person-name {
		flex: 1;
		min-width: 0;
		align-self: stretch;
		display: flex;
		align-items: center;
		padding: 0 10px;
		font-size: var(--type-small-size);
		font-weight: 400;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* Selected: the name panel turns blue in one frame (no transition in the original) */
	.person-card.selected .person-name,
	:global(.flyer.selected .person-name) {
		background: var(--primary);
		color: var(--alternate-text);
	}
	/* The original stays behind as a pale ghost while its copy flies */
	.person-card.ghosted {
		opacity: 0.35;
		box-shadow: none;
	}

	/* Flying copies live on the section but are fixed to the viewport */
	:global(.flyer) {
		position: fixed !important;
		top: 0;
		left: 0;
		z-index: 90;
		margin: 0;
		pointer-events: none;
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3);
		will-change: transform;
	}
	:global(.stack-badge) {
		position: absolute;
		top: -12px;
		left: -12px;
		min-width: 28px;
		height: 28px;
		padding: 0 6px;
		border-radius: 14px;
		background: var(--text);
		color: var(--background);
		font-size: var(--type-small-size);
		font-weight: 400;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		transition: opacity var(--motion-fast) var(--ease-out);
	}
	:global(.stack-badge.shown) {
		opacity: 1;
	}
	:global(body.circle-dragging) {
		cursor: grabbing;
		user-select: none;
	}

	/* --- Circles tray --- */
	.circles-tray {
		background: var(--background);
		border-top: 1px solid var(--border-color);
		padding: 8px 16px 40px;
	}
	.tray-hint {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
	}
	.circles-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 36px;
		padding-top: 36px;
	}
	.circle-slot {
		--d: 128px;
		width: var(--d);
		height: var(--d);
	}

	.circle {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		padding: 0;
		border: none;
		background: none;
		border-radius: 50%;
		color: #fff;
		text-decoration: none;
		font-family: inherit;
		cursor: pointer;
		-webkit-user-drag: none;
	}
	/* Only this layer scales, the label keeps its size, like the original */
	.circle-bg {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: var(--c, #e0e0e0);
		transition: transform 200ms var(--ease-out);
	}
	.circle.grown {
		z-index: 2;
	}
	.circle.grown .circle-bg {
		transform: scale(var(--grow));
	}
	/* Newly created circle: grow, hold, shrink */
	.circle.birth .circle-bg {
		animation: circle-birth var(--birth-total) linear;
	}
	@keyframes circle-birth {
		/* 300ms wait for the dialog to fade · 125ms grow · 1100ms hold · 125ms shrink = 1650ms */
		0%,
		18% {
			transform: scale(1);
			animation-timing-function: var(--ease-out);
		}
		26% {
			transform: scale(var(--grow));
		}
		92% {
			transform: scale(var(--grow));
			animation-timing-function: var(--ease-out);
		}
		100% {
			transform: scale(1);
		}
	}
	.circle-label {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		max-width: 88%;
		pointer-events: none;
	}
	.circle-title {
		font-size: var(--type-section-size);
		font-weight: 700;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}
	.circle-count {
		/* The reference prints the number at the name's size, just dimmer: the
		   count is not a caption. */
		font-size: var(--type-section-size);
		font-weight: 400;
		opacity: 0.75;
	}

	.create-circle {
		--c: var(--track);
		color: var(--secondary-text);
	}
	.create-plus {
		font-size: var(--icon-hero);
	}
	.create-text {
		display: none;
		font-size: var(--type-meta-size);
		text-align: center;
		line-height: var(--type-meta-leading);
	}
	.create-circle:hover .create-plus,
	.create-circle.grown .create-plus {
		display: none;
	}
	.create-circle:hover .create-text,
	.create-circle.grown .create-text {
		display: flex;
	}

	/* --- Orbit: avatars ride the inner rim of the grown circle --- */
	.orbit {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0;
		height: 0;
		pointer-events: none;
		/* grown radius, avatar size and the arm length derive from the circle size */
		--R: calc(var(--d) * var(--grow) / 2);
		--a: calc(var(--d) * 0.3);
		--r: calc(var(--R) - var(--a) / 2 - 3px);
	}
	.orbit-arm {
		position: absolute;
		left: 0;
		top: 0;
		width: 0;
		height: 0;
		transform: rotate(var(--to));
		animation: orbit-arm var(--orbit-ms) var(--ease-out) var(--delay) both;
	}
	/* Enter at 10 o'clock (210°) and sweep counter-clockwise down, across and up */
	@keyframes orbit-arm {
		from {
			transform: rotate(210deg);
		}
		to {
			transform: rotate(var(--to));
		}
	}
	.orbit-avatar {
		position: absolute;
		width: var(--a);
		height: var(--a);
		left: calc(var(--r) - var(--a) / 2);
		top: calc(var(--a) / -2);
		border-radius: 50%;
		border: 2px solid var(--dialog-bg);
		object-fit: cover;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
		/* keep faces upright while the arm rotates */
		transform: rotate(calc(-1 * var(--to)));
		animation: orbit-upright var(--orbit-ms) var(--ease-out) var(--delay) both;
	}
	@keyframes orbit-upright {
		from {
			transform: rotate(-210deg);
			opacity: 0;
		}
		15% {
			opacity: 1;
		}
		to {
			transform: rotate(calc(-1 * var(--to)));
		}
	}
	/* "+N": appears inside at 11 o'clock, rises onto the rim, holds, fades */
	.plus-badge {
		position: absolute;
		--b: calc(var(--d) * 0.22);
		width: var(--b);
		height: var(--b);
		left: calc(var(--b) / -2);
		top: calc(var(--b) / -2);
		border-radius: 50%;
		background: var(--primary);
		color: var(--alternate-text);
		font-size: var(--type-small-size);
		font-weight: 400;
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
		opacity: 0;
		animation: plus-badge var(--badge-total) linear var(--badge-at) both;
	}
	@keyframes plus-badge {
		0% {
			opacity: 0;
			transform: translate(calc(var(--R) * -0.28), calc(var(--R) * -0.38));
		}
		7% {
			opacity: 1;
			transform: translate(calc(var(--R) * -0.28), calc(var(--R) * -0.38));
			animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
		}
		45%,
		85% {
			opacity: 1;
			transform: translate(calc(var(--R) * -0.12), calc(var(--R) * -1));
		}
		100% {
			opacity: 0;
			transform: translate(calc(var(--R) * -0.12), calc(var(--R) * -1));
		}
	}

	/* --- Create dialog (zooms out of the "+" circle, page whitens) --- */
	.dialog-scrim {
		position: fixed;
		inset: 0;
		z-index: 80;
		background: rgba(255, 255, 255, 0.75);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
	}
	.dialog {
		width: min(560px, 100%);
		background: var(--card-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
		padding: 20px 20px 0;
		/* Settles out of the control that opened it (its transform-origin is the
		   click point) over the 130ms menu step; leaving is instant. */
		animation: dialog-in var(--motion-menu) var(--ease-out);
	}
	@keyframes dialog-in {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	.dialog-name {
		width: 100%;
		box-sizing: border-box;
		border: 1px solid var(--secondary);
		border-radius: 2px;
		padding: 8px;
		font-size: var(--type-button-size);
		font-family: inherit;
		outline: none;
	}
	.dialog-people {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		min-height: 96px;
		margin-top: 16px;
		padding: 12px;
		background: var(--background);
		align-content: flex-start;
	}
	.dialog-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--dialog-bg);
		border: 1px solid var(--border-color);
		padding: 2px 8px 2px 2px;
		font-size: var(--type-small-size);
		font-weight: 400;
	}
	.dialog-chip img {
		width: 24px;
		height: 24px;
		object-fit: cover;
	}
	.dialog-foot {
		display: flex;
		gap: 8px;
		padding: 16px 0 20px;
	}
	.dialog-create {
		background: var(--area-places);
		color: var(--area-on-fill);
		border: 1px solid var(--area-places);
		border-radius: 2px;
		padding: 6px 16px;
		font-weight: 400;
		font-size: var(--type-body-size);
		font-family: inherit;
		cursor: pointer;
	}
	.dialog-create:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.dialog-cancel {
		background: var(--dialog-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		padding: 6px 16px;
		font-size: var(--type-body-size);
		font-family: inherit;
		cursor: pointer;
	}

	@media (max-width: 640px) {
		.circle-slot {
			--d: 96px;
		}
		.circles-row {
			gap: 24px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.circle-bg {
			transition: none;
		}
		.circle.birth .circle-bg,
		.dialog {
			animation: none;
		}
	}
</style>
