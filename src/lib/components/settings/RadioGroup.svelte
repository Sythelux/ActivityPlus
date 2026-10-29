<script lang="ts" generics="T extends string | number">
	/**
	 * A small set of mutually exclusive options shown together (2 to 5
	 * options; a select is for longer lists). Labelled by its row.
	 */
	let {
		name,
		value,
		options,
		labelledby,
		describedby,
		onchange
	}: {
		name: string;
		value: T;
		options: readonly { value: T; label: string; hint?: string }[];
		labelledby: string;
		describedby?: string;
		onchange: (next: T) => void;
	} = $props();
</script>

<div class="radio-group" role="radiogroup" aria-labelledby={labelledby} aria-describedby={describedby || undefined}>
	{#each options as option (option.value)}
		<label class="radio">
			<input
				type="radio"
				{name}
				value={option.value}
				checked={option.value === value}
				onchange={() => onchange(option.value)}
			/>
			<span class="radio-text">
				<span class="radio-label">{option.label}</span>
				{#if option.hint}<span class="radio-hint">{option.hint}</span>{/if}
			</span>
		</label>
	{/each}
</div>

<style>
	.radio-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.radio {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		cursor: pointer;
	}
	.radio input {
		margin: 3px 0 0;
		accent-color: var(--secondary);
	}
	.radio-text {
		display: flex;
		flex-direction: column;
	}
	.radio-label {
		font-size: 0.875rem;
		line-height: 1.25rem;
		color: var(--text);
	}
	.radio-hint {
		font-size: 0.8125rem;
		line-height: 1.25rem;
		color: var(--secondary-text);
	}
</style>
