<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	// The bare rail: no tag selected. The layout replaces this URL with the
	// first trending tag once the rail loads; until then (or when there is
	// nothing trending) this hint fills the detail pane.
</script>

<EmptyState icon="tag" title={$t(I18nTags.explore.tags_select_hint)} />
