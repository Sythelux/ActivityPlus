<script lang="ts">
	import type { Entity } from 'megalodon';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * AudienceSelect: the one reuseable "Who can …" dropdown from the 2013
	 * settings page (docs/research/reference-2013-2013-settings.md §1). Every
	 * privacy question used the same control: a value on the right that opens
	 * a menu of audiences with an icon each (globe / lock / circles).
	 *
	 * Backed by Mastodon's status visibility values, so it can also drive the
	 * composer later. Purely presentational: the parent owns the value and
	 * persists the change (autosave).
	 */
	type Audience = Entity.StatusVisibility;

	const OPTIONS: { value: Audience; icon: string; labelTag: string }[] = [
		{ value: 'public', icon: 'public', labelTag: I18nTags.common.status_visibility_public },
		{ value: 'unlisted', icon: 'lock_open', labelTag: I18nTags.common.status_visibility_unlisted },
		{ value: 'private', icon: 'group', labelTag: I18nTags.common.status_visibility_private },
		{ value: 'direct', icon: 'alternate_email', labelTag: I18nTags.common.status_visibility_direct }
	];

	let {
		value,
		onchange,
		disabled = false,
		ariaLabel
	}: {
		/** Current audience. */
		value: Audience;
		/** Called with the newly picked audience. */
		onchange: (next: Audience) => void;
		disabled?: boolean;
		ariaLabel?: string;
	} = $props();

	let open = $state(false);
	let rootEl = $state<HTMLDivElement | null>(null);

	const current = $derived(OPTIONS.find((o) => o.value === value) ?? OPTIONS[0]);

	function select(next: Audience): void {
		open = false;
		if (next !== value) onchange(next);
	}

	// Close on outside click or Escape while the menu is open (the same
	// pattern NotificationPanel uses).
	$effect(() => {
		if (!open) return;
		function onDocumentClick(event: MouseEvent): void {
			if (rootEl && !rootEl.contains(event.target as Node)) open = false;
		}
		function onKeydown(event: KeyboardEvent): void {
			if (event.key === 'Escape') open = false;
		}
		document.addEventListener('click', onDocumentClick);
		document.addEventListener('keydown', onKeydown);
		return () => {
			document.removeEventListener('click', onDocumentClick);
			document.removeEventListener('keydown', onKeydown);
		};
	});
</script>

<div class="audience" bind:this={rootEl}>
	<button
		type="button"
		class="audience-toggle"
		class:disabled
		aria-haspopup="menu"
		aria-expanded={open}
		aria-label={ariaLabel}
		{disabled}
		onclick={() => (open = !open)}
	>
		<span class="material-icons audience-icon" aria-hidden="true">{current.icon}</span>
		<span class="audience-current">{$t(current.labelTag)}</span>
		<span class="material-icons chevron" class:open aria-hidden="true">keyboard_arrow_down</span>
	</button>

	{#if open}
		<ul class="audience-menu dialog-theme-bg-color" role="menu">
			{#each OPTIONS as option (option.value)}
				<li role="none">
					<button
						type="button"
						class="audience-option"
						class:selected={option.value === value}
						role="menuitemradio"
						aria-checked={option.value === value}
						onclick={() => select(option.value)}
					>
						<span class="material-icons audience-icon" aria-hidden="true">{option.icon}</span>
						<span class="audience-label">{$t(option.labelTag)}</span>
						{#if option.value === value}
							<span class="material-icons check" aria-hidden="true">check</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.audience {
		position: relative;
		flex-shrink: 0;
	}

	.audience-toggle {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
	}
	.audience-toggle:hover:not(.disabled) {
		background: color-mix(in srgb, var(--text) 5%, var(--dialog-bg));
	}
	.audience-toggle:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
	.audience-toggle.disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
	.audience-icon {
		font-size: 18px;
		color: var(--secondary-text);
	}
	.chevron {
		font-size: 18px;
		color: var(--secondary-text);
		transition: transform 150ms ease;
	}
	.chevron.open {
		transform: rotate(180deg);
	}

	.audience-menu {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 50;
		min-width: 200px;
		margin: 0;
		padding: 4px 0;
		list-style: none;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
	}
	.audience-option {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 8px 12px;
		border: none;
		background: none;
		color: var(--text);
		font-family: var(--font-family);
		font-size: 13px;
		text-align: left;
		cursor: pointer;
	}
	.audience-option:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.audience-option.selected {
		color: var(--primary);
		font-weight: 600;
	}
	.audience-label {
		flex: 1;
	}
	.check {
		font-size: 18px;
		color: var(--primary);
	}
</style>
