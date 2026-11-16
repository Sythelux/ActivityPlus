<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The search control: one surface, two placements.
	 *
	 * `bar` is the Topbar's slot, `page` is `/search`'s first row, and they are
	 * the same control, not two designs that agree: one geometry (36px tall, the
	 * shared 2px surface corner, `--input-bg` at rest, the primary hairline on
	 * focus), one clear button, one magnifier submit, one set of labels owned
	 * here rather than passed in, one form so Enter and the button are the same
	 * action. A placement contributes its measure and nothing else. The only
	 * difference left is width: below 481px the bar has no room for a field and
	 * draws the magnifier alone, which is the `entry` placement below.
	 *
	 * `entry` is that magnifier: a **link** to `/search`, never a button, because
	 * the invariant is that a search entry never opens a surface without a field
	 *. `SearchPanel` therefore holds no input of its own, and the phone's
	 * magnifier lands on a page whose first row is this same control.
	 *
	 * `filter` is the third placement: the row an area's Menubar
	 * magnifier opens, which narrows the page underneath as you type. It has
	 * nothing to submit, so it has no `<form>` and no submit glyph, filtering is
	 * live, and its one button clears the text or, once the field is empty,
	 * closes the row. Its copy is the filter's own (`I18nTags.filter`), so no area
	 * labels its filter differently from another.
	 *
	 * `lookup` is the fourth: the row Groups → Suggested's "Find a
	 * group" action opens. It is the `page` placement's form (field, clear while
	 * it holds text, the 40px magnifier submit) whose submit lands on `onsubmit`
	 * and goes nowhere else, so it never navigates to `/search`. Its copy names
	 * what it does, a group handle lookup, not a search of everything. Another
	 * lookup (the composer's place search) passes its own `placeholder`,
	 * `label` and `submitLabel` rather than getting a second field; they apply to
	 * `lookup` only.
	 */
	let {
		variant = 'bar',
		value = $bindable(''),
		inputEl = $bindable(null),
		onsubmit,
		oninput,
		onclear,
		onclose,
		onkeydown,
		onfocus,
		onclick,
		onkeyup,
		placeholder: placeholderProp,
		label: labelProp,
		submitLabel: submitLabelProp
	}: {
		variant?: 'bar' | 'page' | 'entry' | 'filter' | 'lookup';
		value?: string;
		inputEl?: HTMLInputElement | null;
		/** Enter, the magnifier, and the keyboard's Search key all land here. */
		onsubmit?: () => void;
		oninput?: () => void;
		/** The clear button emptied the field; the caller syncs its own copy. */
		onclear?: () => void;
		/** The `filter` placement's button was pressed with nothing left to clear. */
		onclose?: () => void;
		onkeydown?: (event: KeyboardEvent) => void;
		onfocus?: () => void;
		onclick?: () => void;
		onkeyup?: () => void;
		/** `lookup` only: what the field says when empty (default: the group lookup's). */
		placeholder?: string;
		/** `lookup` only: the field's accessible name (default: the group lookup's). */
		label?: string;
		/** `lookup` only: the magnifier submit's accessible name (default: the group lookup's). */
		submitLabel?: string;
	} = $props();

	const placeholder = $derived(
		variant === 'filter'
			? $t(I18nTags.filter.label)
			: variant === 'lookup'
				? (placeholderProp ?? $t(I18nTags.groups.search_placeholder))
				: $t(I18nTags.drawer.search_placeholder)
	);
	/** The field's accessible name: the lookup says what it takes, a handle. */
	const fieldLabel = $derived(variant === 'lookup' ? (labelProp ?? $t(I18nTags.groups.search_aria)) : placeholder);
	const submitLabel = $derived(variant === 'lookup' ? (submitLabelProp ?? $t(I18nTags.groups.find_a_group)) : placeholder);
	const clearLabel = $derived(
		variant === 'filter' ? $t(I18nTags.filter.clear) : $t(I18nTags.search.clear)
	);
	const closeLabel = $derived($t(I18nTags.filter.close));

	function clear(): void {
		value = '';
		inputEl?.focus();
		onclear?.();
	}

	function closeFilter(): void {
		value = '';
		onclose?.();
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		onsubmit?.();
	}
</script>

<div class="search-control">
	{#if variant === 'entry'}
		<a class="entry" href="/search" aria-label={placeholder}>
			<span class="material-symbols-outlined entry-icon" aria-hidden="true">search</span>
		</a>
	{:else if variant === 'filter'}
		<!-- Live narrowing has nothing to submit: no form, no magnifier button. The
		     field keeps a leading glyph (the submit glyph is gone) and one button,
		     which clears the text and then closes the row. -->
		<div class="control filter">
			<div class="wrap">
				<span class="material-symbols-outlined lead-icon" aria-hidden="true">search</span>
				<input
					class="input"
					type="search"
					name="search"
					bind:this={inputEl}
					bind:value
					placeholder={placeholder}
					aria-label={placeholder}
					{onfocus}
					{oninput}
					{onclick}
					{onkeyup}
					{onkeydown}
				/>
				<button
					class="clear"
					type="button"
					aria-label={value ? clearLabel : closeLabel}
					onclick={value ? clear : closeFilter}
				>
					<span class="material-symbols-outlined clear-icon" aria-hidden="true">close</span>
				</button>
			</div>
		</div>
	{:else}
		<form class="control" class:bar={variant === 'bar'} onsubmit={submit}>
			<div class="wrap">
				<input
					class="input"
					type="search"
					name="search"
					bind:this={inputEl}
					bind:value
					enterkeyhint="search"
					placeholder={placeholder}
					aria-label={fieldLabel}
					{onfocus}
					{oninput}
					{onclick}
					{onkeyup}
					{onkeydown}
				/>
				{#if value}
					<button class="clear" type="button" aria-label={clearLabel} onclick={clear}>
						<span class="material-symbols-outlined clear-icon" aria-hidden="true">close</span>
					</button>
				{/if}
			</div>
			<button class="go" type="submit" aria-label={submitLabel}>
				<span class="material-symbols-outlined go-icon" aria-hidden="true">search</span>
			</button>
		</form>
	{/if}
</div>

<style>
	/* The control's whole geometry, declared once. Both placements read these,
	   and `entry` is the same magnifier the submit button is, so a phone's link
	   occupies the pixel its button did before hydration. */
	.search-control {
		--search-control-height: 36px;
		width: 100%;
	}

	.control {
		display: flex;
		width: 100%;
		height: var(--search-control-height);
	}

	.wrap {
		display: flex;
		align-items: center;
		gap: 4px;
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0 2px 0 var(--space-md);
		background: var(--input-bg);
		border: var(--hairline) solid transparent;
		border-right: none;
		border-radius: var(--radius-surface) 0 0 var(--radius-surface);
		transition:
			background-color var(--motion-fast) var(--ease-out),
			border-color var(--motion-fast) var(--ease-out);
	}
	/* One focus treatment for every placement: the hairline turns primary and
	   the field lifts onto the card surface, which is the same move in both
	   themes. */
	.wrap:focus-within {
		background: var(--card-bg);
		border-color: var(--primary);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}

	/* The filter placement has no submit glyph, so the field owns the whole box:
	   the corner closes at both ends and the leading magnifier takes the glyph's
	   place (the strip's action already announced this surface). */
	.control.filter .wrap {
		padding-left: var(--space-sm);
		border-right: var(--hairline) solid transparent;
		border-radius: var(--radius-surface);
	}
	.lead-icon {
		flex: 0 0 auto;
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}

	.input {
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0;
		background: transparent;
		border: none;
		font-family: inherit;
		font-size: var(--type-body-size);
		outline: none;
		color: var(--text);
	}
	.input::placeholder {
		color: var(--secondary-text);
	}
	/* The control owns its own clear affordance; the browser's extra one would
	   sit beside it in WebKit and only appear there. */
	.input::-webkit-search-cancel-button {
		-webkit-appearance: none;
		appearance: none;
	}

	.clear {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 0 0 auto;
		width: 28px;
		height: 100%;
		padding: 0;
		background: none;
		border: none;
		cursor: pointer;
		color: var(--secondary-text);
	}
	.clear:hover {
		color: var(--text);
	}
	.clear-icon {
		font-size: var(--icon-nav);
	}

	.go,
	.entry {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 40px;
		height: var(--search-control-height);
		background: var(--primary);
		border: none;
		cursor: pointer;
		transition: filter var(--motion-fast) var(--ease-out);
	}
	.go {
		border-radius: 0 var(--radius-surface) var(--radius-surface) 0;
	}
	.entry {
		border-radius: var(--radius-surface);
		text-decoration: none;
	}
	.go:hover,
	.entry:hover {
		filter: brightness(0.88);
		text-decoration: none;
	}
	.go-icon,
	.entry-icon {
		font-size: var(--icon-nav);
		color: var(--alternate-text);
	}

	/* A phone's bar keeps the magnifier and drops the field: the link above is
	   what it renders, and this is the pre-hydration half of the same answer, in
	   the same place, at the same size, so nothing moves when the link replaces
	   it. The width is the one `src/lib/search/entry.ts` decides. */
	@media (max-width: 480px) {
		.control.bar .wrap {
			display: none;
		}
		.control.bar .go {
			border-radius: var(--radius-surface);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.wrap,
		.go,
		.entry {
			transition: none;
		}
	}
</style>
