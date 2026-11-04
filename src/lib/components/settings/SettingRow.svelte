<script lang="ts">
	import type { Snippet } from 'svelte';
	import Notice from '$lib/components/Notice.svelte';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';

	/**
	 * One setting: label + help on the left, the control on the right (or
	 * below, for `stacked` rows such as lists of entries). Hidden while a
	 * search does not match `id`. A disabled row shows its `reason` as visible
	 * text, linked to the control through `describedBy` (STYLE_GUIDE "grey,
	 * not hide"). A failed save renders its error under the row.
	 */
	let {
		id,
		label,
		hint,
		reason,
		disabled = false,
		stacked = false,
		control,
		children
	}: {
		/** Row id from `SETTINGS_ROWS`. */
		id: string;
		label: string;
		hint?: string;
		/** Why the row is disabled; shown whenever `disabled` is true. */
		reason?: string;
		disabled?: boolean;
		/** Put the control under the label instead of beside it. */
		stacked?: boolean;
		/** The control; receives the ids to use for `aria-labelledby` / `aria-describedby`. */
		control?: Snippet<[{ labelId: string; describedBy: string }]>;
		/** Extra content under the row (lists, forms). */
		children?: Snippet;
	} = $props();

	const page = getSettingsPage();
	const base = $derived(`setting-${id.replace(/\W/g, '-')}`);
	const labelId = $derived(`${base}-label`);
	const hintId = $derived(`${base}-hint`);
	const reasonId = $derived(`${base}-reason`);
	const describedBy = $derived(
		[hint ? hintId : '', disabled && reason ? reasonId : ''].filter(Boolean).join(' ')
	);
	const error = $derived(page.errors[id]);
</script>

{#if page.isRowVisible(id)}
	<div class="setting-row" class:disabled class:stacked data-setting-row={id}>
		<div class="setting-main">
			<div class="setting-text">
				<span class="setting-label" id={labelId}>{label}</span>
				{#if hint}<span class="setting-hint" id={hintId}>{hint}</span>{/if}
				{#if disabled && reason}
					<span class="setting-reason" id={reasonId}>
						<span class="material-symbols-outlined" aria-hidden="true">info</span>
						{reason}
					</span>
				{/if}
			</div>
			{#if control}
				<div class="setting-control">{@render control({ labelId, describedBy })}</div>
			{/if}
		</div>
		{#if children}
			<div class="setting-body">{@render children()}</div>
		{/if}
		{#if error}
			<div class="setting-error">
				<Notice tone="error" placement="inline">{error}</Notice>
			</div>
		{/if}
	</div>
{/if}

<style>
	.setting-row {
		padding: 10px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.setting-row:first-child {
		border-top: none;
	}
	.setting-main {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.stacked .setting-main {
		flex-direction: column;
		align-items: stretch;
		gap: 8px;
	}
	.setting-text {
		min-width: 0;
	}
	.setting-label {
		display: block;
		font-size: var(--type-button-size);
		line-height: var(--type-button-leading);
		font-weight: 600;
		color: var(--text);
	}
	.setting-hint {
		display: block;
		margin-top: 2px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
	/* The reason stays at full contrast while the row is greyed. */
	.setting-reason {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 4px;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
	}
	.setting-reason .material-symbols-outlined {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.disabled .setting-label,
	.disabled .setting-hint,
	.disabled .setting-control {
		opacity: 0.55;
	}
	.setting-control {
		flex-shrink: 0;
	}
	.setting-body {
		margin-top: 8px;
	}
	.setting-error {
		margin-top: 8px;
	}

	@media (max-width: 600px) {
		.setting-main {
			flex-direction: column;
			align-items: stretch;
			gap: 8px;
		}
		.setting-control {
			align-self: flex-end;
		}
		.stacked .setting-control {
			align-self: stretch;
		}
	}
</style>
