<script lang="ts">
	import PopupButton from '$lib/components/PopupButton.svelte';
	import Popover from '$lib/components/Popover.svelte';
	import { topbarPopup } from '$lib/stores/topbarPopup';

	/**
	 * WaffleMenu, "More from Activity+" apps grid.
	 * Uses PopupButton for the shared shell, Popover for the popup.
	 * Cross-closes with NotificationPanel via topbarPopup store.
	 */
	let open = $state(false);

	// When our open state changes, update the store
	$effect(() => {
		if (open) {
			topbarPopup.set('waffle');
		} else if ($topbarPopup === 'waffle') {
			topbarPopup.set(null);
		}
	});

	// When another popup opens, close ourselves
	$effect(() => {
		if ($topbarPopup !== 'waffle' && open) {
			open = false;
		}
	});
</script>

<PopupButton icon="apps" label="More from Activity+" bind:open>
	<Popover onclose={() => (open = false)}>
		<div class="waffle-header">More from Activity+</div>
		<div class="waffle-grid">
			<a href="#" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-blue">group</span>
				<span class="waffle-label">People</span>
			</a>
			<a href="#" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-blue-light">photo</span>
				<span class="waffle-label">Photos</span>
			</a>
			<a href="#" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-orange">local_fire_department</span>
				<span class="waffle-label">What's Hot</span>
			</a>
			<a href="#" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-green">videocam</span>
				<span class="waffle-label">Gatherings</span>
			</a>
			<a href="#" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-grey">article</span>
				<span class="waffle-label">Pages</span>
			</a>
			<a href="/settings" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-grey">settings</span>
				<span class="waffle-label">Settings</span>
			</a>
			<a href="/lists" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-red">circles</span>
				<span class="waffle-label">Lists</span>
			</a>
			<a href="/notifications" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-amber">notifications</span>
				<span class="waffle-label">Notifications</span>
			</a>
		</div>
		<div class="waffle-footer">
			<a href="#">Help</a>
		</div>
	</Popover>
</PopupButton>

<style>
	.waffle-header {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: #424753;
		padding: 0 0 8px;
	}
	.waffle-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 4px;
	}
	.waffle-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding: 8px;
		border-radius: 2px;
		text-decoration: none;
		color: #1b1c1c;
		transition: background 0.16s;
	}
	.waffle-item:hover {
		background: #f5f3f3;
		text-decoration: none;
	}
	.waffle-icon {
		font-size: 24px;
	}
	.waffle-label {
		font-size: 11px;
	}
	.waffle-blue { color: #1a73e8; }
	.waffle-blue-light { color: #4285f4; }
	.waffle-orange { color: #ea4335; }
	.waffle-green { color: #34a853; }
	.waffle-grey { color: #5f6368; }
	.waffle-red { color: #db4437; }
	.waffle-amber { color: #f9ab00; }
	.waffle-footer {
		border-top: 1px solid #e3e2e2;
		padding-top: 8px;
		margin-top: 8px;
		text-align: center;
	}
	.waffle-footer a {
		font-size: 11px;
		color: #1a73e8;
		text-decoration: none;
	}
	.waffle-footer a:hover {
		text-decoration: underline;
	}
</style>
