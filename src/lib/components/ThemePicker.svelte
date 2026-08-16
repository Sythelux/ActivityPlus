<script lang="ts">
	import { settings } from '$lib/stores/settings';
	import { THEME_PRESETS, type ThemeName } from '$lib/themes';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Compact theme switcher for the sidebar. A "Theme" row shows the active
	 * preset; clicking it opens a popover menu listing all presets. Selecting
	 * one persists it via the settings store; the layout's `$effect` re-applies
	 * the CSS custom properties, so the whole app re-themes instantly.
	 */

	let open = $state(false);
	let rootEl = $state<HTMLDivElement | null>(null);

	const currentTheme = $derived($settings.themeName);

	function selectTheme(name: ThemeName): void {
		settings.setTheme(name);
		open = false;
	}

	// Close on outside click or Escape while the menu is open.
	$effect(() => {
		if (!open) return;

		function onDocumentClick(event: MouseEvent): void {
			if (rootEl && !rootEl.contains(event.target as Node)) {
				open = false;
			}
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

<div class="theme-picker" bind:this={rootEl}>
	<button
		class="theme-toggle"
		onclick={() => (open = !open)}
		aria-haspopup="menu"
		aria-expanded={open}
	>
		<span class="material-icons theme-icon" aria-hidden="true">palette</span>
		<span class="theme-label">{$t(I18nTags.settings.theme_label)}</span>
		<span class="theme-current secondary-read-text-color">{currentTheme}</span>
		<span class="material-icons chevron" class:open={open} aria-hidden="true">keyboard_arrow_down</span>
	</button>

	{#if open}
		<ul class="theme-menu dialog-theme-bg-color" role="menu">
			{#each THEME_PRESETS as preset (preset.name)}
				<li role="none">
					<button
						class="theme-option"
						class:selected={preset.name === currentTheme}
						role="menuitemradio"
						aria-checked={preset.name === currentTheme}
						onclick={() => selectTheme(preset.name)}
					>
						<span class="swatches" aria-hidden="true">
							<span style={`background-color: ${preset.colors.primary}`}></span>
							<span style={`background-color: ${preset.colors.secondary}`}></span>
							<span style={`background-color: ${preset.colors.background}`}></span>
						</span>
						<span class="option-name">{preset.name}</span>
						<span class="material-icons check" class:selected={preset.name === currentTheme}
							>check</span
						>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.theme-picker {
		position: relative;
		margin: 8px 0 4px;
	}

	.theme-toggle {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		background: none;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 15px;
		color: var(--text);
	}
	.theme-toggle:hover {
		background: rgba(0, 0, 0, 0.04);
	}

	.theme-icon {
		font-size: 22px;
		color: var(--secondary);
	}
	.theme-label {
		font-weight: 600;
	}
	.theme-current {
		flex: 1;
		min-width: 0;
		text-align: right;
		font-size: 14px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chevron {
		font-size: 18px;
		color: var(--secondary-text);
		transition: transform 0.2s;
	}
	.chevron.open {
		transform: rotate(180deg);
	}

	.theme-menu {
		position: absolute;
		bottom: calc(100% + 8px);
		left: 0;
		width: 100%;
		list-style: none;
		margin: 0;
		padding: 6px 0;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
		z-index: 30;
	}

	.theme-option {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		background: none;
		border: none;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 14px;
		color: var(--text);
		text-align: left;
	}
	.theme-option:hover {
		background: rgba(0, 0, 0, 0.06);
	}
	.theme-option.selected {
		color: var(--primary);
		font-weight: 600;
	}

	.swatches {
		display: inline-flex;
		gap: 2px;
	}
	.swatches span {
		width: 14px;
		height: 14px;
		border-radius: 3px;
		border: 1px solid var(--border-color);
	}

	.option-name {
		flex: 1;
	}

	.check {
		font-size: 18px;
		color: var(--primary);
		visibility: hidden;
	}
	.check.selected {
		visibility: visible;
	}
</style>