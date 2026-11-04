<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		DEFAULT_SETTINGS_CATEGORY,
		settingsCategoryHref
	} from '$lib/search/settingsSearch';

	/**
	 * `/settings`. The Menubar strip is the only
	 * category list at every width, so this route has nothing of its own to
	 * render: it forwards to the first category. A `?q=` deep link keeps its
	 * query, so the forwarded page still shows the cross-category search.
	 */
	onMount(() => {
		if (typeof window === 'undefined') return;
		void goto(`${settingsCategoryHref(DEFAULT_SETTINGS_CATEGORY)}${page.url.search}`, {
			replaceState: true
		});
	});
</script>
