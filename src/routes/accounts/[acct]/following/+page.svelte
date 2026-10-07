<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { getProfileState } from '$lib/profile/context';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import ProfilePeopleList from '$lib/components/ProfilePeopleList.svelte';

	const profile = getProfileState();
</script>

<svelte:head>
	<title>{$t(I18nTags.profile.following)}, {profile.account?.display_name ?? ''}, {APP_NAME}</title>
</svelte:head>

<ProfilePeopleList kind="following" />
