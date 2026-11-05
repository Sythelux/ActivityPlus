<script lang="ts">
	/**
	 * The 2013-style switch with a round knob, as a `role="switch"` checkbox.
	 * Controlled: it shows `checked` and reports the requested value through
	 * `onchange`; the caller decides whether the change sticks.
	 */
	let {
		checked,
		disabled = false,
		labelledby,
		describedby,
		onchange
	}: {
		checked: boolean;
		disabled?: boolean;
		labelledby: string;
		describedby?: string;
		onchange: (next: boolean) => void;
	} = $props();

	function onChange(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const next = input.checked;
		// Show the prop until the caller applies the change.
		input.checked = checked;
		onchange(next);
	}
</script>

<label class="switch">
	<input
		type="checkbox"
		role="switch"
		name="switch"
		{checked}
		{disabled}
		aria-checked={checked}
		aria-labelledby={labelledby}
		aria-describedby={describedby || undefined}
		onchange={onChange}
	/>
	<span class="track"><span class="knob"></span></span>
</label>

<style>
	.switch {
		position: relative;
		display: inline-block;
		width: 40px;
		height: 20px;
		flex-shrink: 0;
		cursor: pointer;
	}
	.switch input {
		position: absolute;
		opacity: 0;
		width: 0;
		height: 0;
	}
	.switch input:disabled + .track {
		cursor: default;
	}
	.track {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		background: var(--track);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--dialog-bg);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
		transition: transform var(--motion-fast) var(--ease-out);
	}
	input:checked + .track {
		background: var(--secondary);
	}
	input:checked + .track .knob {
		transform: translateX(20px);
	}
	input:focus-visible + .track {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}
</style>
