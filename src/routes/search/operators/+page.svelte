<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { loadSearchProfile } from '$lib/search/profile';
	import type { SearchProfile } from '$lib/search/types';
	import OperatorPanel from '$lib/components/OperatorPanel.svelte';

	/**
	 * `/search/operators`: the operator reference as a page (issues #80, #85).
	 *
	 * The waffle's Help entry lands here, so the same catalogue the box teaches
	 * is reachable without starting a search. Rendered from the catalogue the
	 * parser validates against, so the page cannot document a prefix the app
	 * does not implement.
	 */
	let profile = $state<SearchProfile | null>(null);

	$effect(() => {
		if (!browser) return;
		let cancelled = false;
		void loadSearchProfile({
			serverUri: $auth.mastodonServerUri ?? '',
			accessToken: $auth.accessToken ?? '',
			providers: {
				eventProviders: $settings.eventProviders.length > 0,
				groupProviders: $settings.groupProviders.length > 0,
				mapsProvider: Boolean($settings.mapsSearchProvider)
			}
		}).then((loaded) => {
			if (!cancelled) profile = loaded;
		});
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.search.operators_title)}, {APP_NAME}</title>
</svelte:head>

<main class="operators-page">
	<header class="page-head">
		<h1 class="page-title">{$t(I18nTags.search.operators_title)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.search.operators_sub)}</p>
	</header>

	<OperatorPanel presentation="sheet" {profile} problems={[]} activePrefix={null} />
</main>

<style>
	.operators-page {
		padding-top: 8px;
		max-width: 760px;
		margin: 0 auto;
	}
	.page-head {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: 22px;
		font-weight: 400;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 13px;
	}
</style>
