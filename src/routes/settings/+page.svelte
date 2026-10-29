<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		DEFAULT_SETTINGS_CATEGORY,
		settingsCategoryHref
	} from '$lib/search/settingsSearch';

	/**
	 * `/settings` (issue #107). On desktop the shell shows the category list
	 * beside the pane, so this route forwards to the first category; on mobile
	 * the category list *is* this page and the pane stays hidden until a
	 * category is opened. A `?q=` deep link keeps its query, so the forwarded
	 * page still shows the cross-category search results.
	 */
	onMount(() => {
		if (typeof window === 'undefined') return;
		if (window.matchMedia('(min-width: 900px)').matches) {
			void goto(`${settingsCategoryHref(DEFAULT_SETTINGS_CATEGORY)}${page.url.search}`, {
				replaceState: true
			});
		}
	});
</script>


