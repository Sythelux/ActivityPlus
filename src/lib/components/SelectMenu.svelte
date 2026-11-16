<script lang="ts" generics="T extends string | number">
	import { tick } from 'svelte';
	import { anchored } from '$lib/anchored';

	/**
	 * SelectMenu: the one custom dropdown Activity+ uses wherever a native
	 * `<select>` used to be. The browser's own option popup cannot be styled,
	 * so it ignores the theme and reads wrong in both Light and Dark.
	 *
	 * Generalised from `AudienceSelect`, which was the 2013 settings page's
	 * "Who can …" control: the current value on the right, opening a menu of
	 * options, each with an optional icon and a check on the current one.
	 *
	 * Controlled and purely presentational: the parent owns `value` and decides
	 * whether a change sticks (Settings persists it through an autosave).
	 *
	 * Keyboard/ARIA is the listbox-button pattern: the trigger advertises
	 * `aria-haspopup="listbox"` + `aria-expanded` + `aria-controls`; opening
	 * moves focus onto the selected `role="option"`, and the options carry a
	 * roving `tabindex="-1"` (focus is programmed, so Tab leaves the menu and
	 * closes it). Arrow Up/Down stop at the ends instead of wrapping, like a
	 * native `<select>`: on a long language list the last option should announce
	 * the end rather than teleport back to the top. Home/End jump to the ends
	 * exactly. Printable characters type ahead: the keys are buffered for 500ms
	 * of quiet, and each one focuses the next option whose label starts with the
	 * buffer (case-insensitive, wrapping past the end back to the start), with a
	 * repeated letter cycling through that letter's options. Enter/Space activate
	 * the focused option through its native button, Escape closes and returns
	 * focus to the trigger, and a click outside closes without stealing focus.
	 */
	type SelectOption = {
		value: T;
		label: string;
		/** Material Icons ligature, e.g. `public`. */
		icon?: string;
		/** Second line inside the menu, for options that need explaining. */
		description?: string;
	};

	let {
		value,
		options,
		onchange,
		ariaLabel,
		labelledby,
		describedby,
		disabled = false,
		align = 'right'
	}: {
		/** Current value. */
		value: T;
		options: readonly SelectOption[];
		/** Called with the newly picked value. */
		onchange: (next: T) => void;
		/** Accessible name when no visible label element is available. */
		ariaLabel?: string;
		/** Id of the visible label (e.g. `SettingRow`'s). */
		labelledby?: string;
		/** Id(s) of the help/reason text (e.g. `SettingRow`'s). */
		describedby?: string;
		disabled?: boolean;
		/** Which trigger edge the menu lines up with. */
		align?: 'left' | 'right';
	} = $props();

	// `$props.id()` gives every instance its own id prefix, so two rows on one
	// page cannot collide on `aria-labelledby` / `aria-controls`.
	const uid = $props.id();
	const listId = $derived(`${uid}-listbox`);
	const valueId = $derived(`${uid}-value`);
	const hiddenLabelId = $derived(`${uid}-label`);

	// The trigger is named "label + current value": a listbox button has no
	// `value` of its own the way a native `<select>` does, so the value has to
	// be part of the name to be announced at all.
	const nameIds = $derived(
		[labelledby ?? (ariaLabel ? hiddenLabelId : ''), valueId].filter(Boolean).join(' ')
	);
	const menuLabelIds = $derived(labelledby ?? (ariaLabel ? hiddenLabelId : undefined));

	let open = $state(false);
	let rootEl = $state<HTMLDivElement | null>(null);
	let triggerEl = $state<HTMLButtonElement | null>(null);
	let menuEl = $state<HTMLUListElement | null>(null);

	const currentIndex = $derived(options.findIndex((option) => option.value === value));
	const current = $derived(currentIndex >= 0 ? options[currentIndex] : undefined);
	const expanded = $derived(open && !disabled);

	/** How long a typed prefix stays live before the next key starts a new one. */
	const TYPEAHEAD_RESET_MS = 500;

	let typeahead = '';
	let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

	function clearTypeahead(): void {
		if (typeaheadTimer !== undefined) clearTimeout(typeaheadTimer);
		typeaheadTimer = undefined;
		typeahead = '';
	}

	function optionEls(): HTMLElement[] {
		return Array.from(menuEl?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
	}

	/**
	 * Index of the option at or after `from` whose label starts with `prefix`,
	 * wrapping past the end. An option that ever carries `aria-disabled` is
	 * skipped, so the typeahead cannot strand focus on one that will not activate.
	 */
	function typeaheadMatch(prefix: string, from: number): number {
		const items = optionEls();
		if (items.length === 0) return -1;
		const needle = prefix.toLowerCase();
		for (let step = 0; step < items.length; step += 1) {
			const index = (((from + step) % items.length) + items.length) % items.length;
			if (items[index]?.getAttribute('aria-disabled') === 'true') continue;
			const label = options[index]?.label ?? '';
			if (label.toLowerCase().startsWith(needle)) return index;
		}
		return -1;
	}

	/**
	 * Typeahead is the listbox pattern's "type a letter to jump" affordance.
	 * `focused` is the focused option. A one-character buffer (a fresh or
	 * repeated letter) searches from the option after it, so it moves on and a
	 * repeated letter cycles through its matches. A longer buffer searches from
	 * the focused option itself, so typing "en" on "English" stays there.
	 */
	function typeaheadFrom(event: KeyboardEvent, focused: number): void {
		// Modifier chords are commands (Ctrl+F, Cmd+arrow), never a search.
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		// Space activates the focused option through its native button.
		if (event.key.length !== 1 || event.key === ' ') return;
		// Same letter as a one-character buffer: keep the buffer short so the
		// search advances to the next match rather than building "eee".
		if (typeahead !== event.key) typeahead += event.key;
		if (typeaheadTimer !== undefined) clearTimeout(typeaheadTimer);
		typeaheadTimer = setTimeout(clearTypeahead, TYPEAHEAD_RESET_MS);
		const from = typeahead.length > 1 ? focused : focused + 1;
		const match = typeaheadMatch(typeahead, from);
		if (match >= 0) focusOption(match);
	}

	/**
	 * Focus the option at `index`, stopping at the ends. No wrap: a native
	 * `<select>` and a listbox button both hold at the first and last option,
	 * which is what makes the end of a long list legible to a keyboard user.
	 * `openMenu()` and Home/End pass an index already inside the range, so
	 * clamping leaves their landing exact.
	 */
	function focusOption(index: number): void {
		const items = optionEls();
		if (items.length === 0) return;
		const clamped = Math.min(Math.max(index, 0), items.length - 1);
		items[clamped]?.focus();
	}

	async function openMenu(index = currentIndex): Promise<void> {
		if (disabled) return;
		open = true;
		// The list exists only while open, so wait for it before focusing.
		await tick();
		focusOption(index < 0 ? 0 : index);
	}

	function closeMenu(restoreFocus: boolean): void {
		open = false;
		if (restoreFocus) triggerEl?.focus();
	}

	function select(next: T): void {
		closeMenu(true);
		if (next !== value) onchange(next);
	}

	// Enter/Space would otherwise fire the button's click as well and toggle
	// the menu straight back shut.
	function onTriggerKeydown(event: KeyboardEvent): void {
		if (disabled) return;
		const opens =
			event.key === 'ArrowDown' ||
			event.key === 'ArrowUp' ||
			event.key === 'Enter' ||
			event.key === ' ';
		if (!opens) return;
		event.preventDefault();
		void openMenu();
	}

	function onMenuKeydown(event: KeyboardEvent): void {
		const index = optionEls().indexOf(document.activeElement as HTMLElement);
		// A navigation key ends the typeahead search, so the next letter starts a
		// fresh prefix instead of extending one the user has already moved away
		// from ("en", ArrowDown, "f" must search "f", not "enf").
		if (event.key.length !== 1) clearTypeahead();
		switch (event.key) {
			case 'ArrowDown':
				event.preventDefault();
				focusOption(index + 1);
				break;
			case 'ArrowUp':
				event.preventDefault();
				focusOption(index - 1);
				break;
			case 'Home':
				event.preventDefault();
				focusOption(0);
				break;
			case 'End':
				event.preventDefault();
				focusOption(optionEls().length - 1);
				break;
			case 'Tab':
				// Let focus leave naturally; just drop the menu.
				closeMenu(false);
				break;
			default:
				// Anything else that is a single printable character is a
				// typeahead search; the guards live in `typeaheadFrom`, so this
				// branch only has to pass the focused option.
				if (!disabled) typeaheadFrom(event, index);
				break;
		}
	}

	// Close on outside click or Escape while the menu is open (the same
	// pattern Popover and NotificationPanel use). `composedPath()` rather than
	// `contains()`: selecting an option swaps the menu out of the DOM, which
	// would make a later document listener read the click as "outside".
	$effect(() => {
		if (!expanded) return;
		function onDocumentClick(event: MouseEvent): void {
			// The menu is portalled to <body>, so it is outside rootEl: test both.
			const path = event.composedPath();
			if (rootEl && !path.includes(rootEl) && !(menuEl && path.includes(menuEl))) closeMenu(false);
		}
		function onDocumentKeydown(event: KeyboardEvent): void {
			if (event.key === 'Escape') closeMenu(true);
		}
		document.addEventListener('click', onDocumentClick);
		document.addEventListener('keydown', onDocumentKeydown);
		return () => {
			document.removeEventListener('click', onDocumentClick);
			document.removeEventListener('keydown', onDocumentKeydown);
		};
	});

	// A control that gets disabled while its menu is open (Timeline's columns
	// row switching to Single, Posting while the account loads) closes instead
	// of leaving focus in a dead menu.
	$effect(() => {
		if (disabled && open) open = false;
	});

	// A closed menu must not leave a live typeahead timer behind (nor a stale
	// buffer for the next open). Keyed on `open` rather than called from
	// `closeMenu()`, because the disabled effect above closes the menu directly
	// and would skip it; the teardown also runs when the component is destroyed.
	$effect(() => {
		if (!open) return;
		return () => clearTypeahead();
	});
</script>

<div class="select" bind:this={rootEl}>
	{#if ariaLabel && !labelledby}
		<span class="sr-only" id={hiddenLabelId}>{ariaLabel}</span>
	{/if}

	<button
		type="button"
		class="select-trigger"
		class:disabled
		bind:this={triggerEl}
		aria-haspopup="listbox"
		aria-expanded={expanded}
		aria-controls={expanded ? listId : undefined}
		aria-labelledby={nameIds}
		aria-describedby={describedby || undefined}
		{disabled}
		onclick={(event) => {
			// Keep the click off a surrounding card's navigation handler.
			event.stopPropagation();
			if (expanded) closeMenu(true);
			else void openMenu();
		}}
		onkeydown={onTriggerKeydown}
	>
		{#if current?.icon}
			<span class="material-symbols-outlined select-icon" aria-hidden="true">{current.icon}</span>
		{/if}
		<span class="select-value" id={valueId}>{current?.label ?? ''}</span>
		<span class="material-symbols-outlined chevron" class:open={expanded} aria-hidden="true"
			>keyboard_arrow_down</span
		>
	</button>

	{#if expanded}
		<ul
			class="select-menu dialog-theme-bg-color"
			class:align-left={align === 'left'}
			id={listId}
			role="listbox"
			aria-labelledby={menuLabelIds}
			bind:this={menuEl}
			use:anchored={{
				anchor: () => triggerEl,
				placement: align === 'left' ? 'bottom-left' : 'bottom-right',
				gap: 4,
				matchWidth: true
			}}
			onclick={(event) => event.stopPropagation()}
			onkeydown={onMenuKeydown}
		>
			{#each options as option (option.value)}
				<li role="none">
					<button
						type="button"
						class="select-option"
						class:selected={option.value === value}
						role="option"
						aria-selected={option.value === value}
						tabindex="-1"
						onclick={() => select(option.value)}
					>
						{#if option.icon}
							<span class="material-symbols-outlined select-icon" aria-hidden="true">{option.icon}</span>
						{/if}
						<span class="select-option-text">
							<span class="select-option-label">{option.label}</span>
							{#if option.description}
								<span class="select-option-desc">{option.description}</span>
							{/if}
						</span>
						{#if option.value === value}
							<span class="material-symbols-outlined check" aria-hidden="true">check</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.select {
		position: relative;
		display: inline-flex;
		max-width: 100%;
		vertical-align: middle;
	}

	/* Compact control: 2px, `--track` stroke, 14px text (DESIGN "Inputs").
	   The 11rem floor keeps the Settings control column even instead of
	   letting each row shrink to its shortest value. */
	.select-trigger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 11rem;
		max-width: 100%;
		padding: 6px 10px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: var(--type-button-leading);
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.select-trigger:hover:not(.disabled) {
		background: color-mix(in srgb, var(--text) 5%, var(--dialog-bg));
	}
	.select-trigger:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}
	/* 0.7 here compounds with `SettingRow`'s 0.55 row dim to land on DESIGN's
	   "Disabled Ink" 0.38; on its own (admin, a bare control) it is a mild
	   fade plus the not-allowed cursor, not a ghost. */
	.select-trigger.disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.select-value {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.select-icon {
		/* Icon scale: 1.25rem, the trigger's own 1.25rem line box. */
		font-size: var(--icon-standard);
		color: var(--secondary-text);
	}

	/* The chevron sits on the trigger's far edge, not after the label, so a
	   column of controls lines its arrows up whatever each value's length. */
	.chevron {
		margin-left: auto;
		font-size: var(--icon-nav);
		color: var(--secondary-text);
		transition: transform var(--motion-fast) var(--ease-out);
	}
	.chevron.open {
		transform: rotate(180deg);
	}

	/* In-surface menu: the tight 0 2px 10px recipe, right-aligned under the
	   trigger unless the caller asks for the left edge. Portalled to <body> and
	   pinned by `anchored` (position/offsets come from there; the rules below
	   are the pre-measure fallback), so no card or panel can clip it. */
	.select-menu {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 60;
		min-width: 11rem;
		max-width: min(20rem, calc(100vw - 24px));
		/* The longest list here is 11 column counts: cap it and scroll so the
		   menu cannot run off the bottom of a short window. */
		max-height: min(24rem, calc(100vh - 2rem));
		overflow-y: auto;
		margin: 0;
		padding: 4px 0;
		list-style: none;
		border: 1px solid var(--track);
		border-radius: 2px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
		/* Settles out of the trigger over the 130ms menu step; leaving
		   is instant, since the menu is removed rather than animated out. */
		transform-origin: top right;
		transition:
			opacity var(--motion-menu) var(--ease-out),
			transform var(--motion-menu) var(--ease-out);
	}
	.select-menu.align-left {
		right: auto;
		left: 0;
		transform-origin: top left;
	}
	@starting-style {
		.select-menu {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	.select-option {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 7px 12px;
		border: none;
		background: none;
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		line-height: var(--type-button-leading);
		text-align: left;
		cursor: pointer;
	}
	.select-option:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.select-option:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: -2px;
	}
	.select-option.selected {
		color: var(--primary);
		font-weight: 600;
	}

	.select-option-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}
	.select-option-label {
		white-space: nowrap;
	}
	.select-option-desc {
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		font-weight: 400;
		color: var(--secondary-text);
	}

	.check {
		font-size: var(--icon-nav);
		color: var(--primary);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
