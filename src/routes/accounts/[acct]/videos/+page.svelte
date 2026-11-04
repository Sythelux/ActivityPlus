<script lang="ts">
	import ProfileMedia from '$lib/components/ProfileMedia.svelte';
	import { getProfileState } from '$lib/profile/context';
	import { profileTabTitle } from '$lib/profile/head';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	const profile = getProfileState();
</script>

<svelte:head>
	<title>{profileTabTitle(profile.account?.display_name || profile.account?.username, $t(I18nTags.profile.videos))}</title>
</svelte:head>

<ProfileMedia kind="videos" />
