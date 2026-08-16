/**
 * English message catalog, ported 1:1 from `src.bak/i18n/en.ts` (keys are
 * the FLAT `I18nTags` values, so catalogs map 1:1). Appended at the bottom:
 * new keys for UI strings the rewrite introduced (same per-namespace flat
 * naming). Locales without a key fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Cuckoo Plus',
	oauth_login_hint: 'Authorize Login',
	oauth_server_input_label: 'Mastodon URL',
	oauth_please_input_server_url: 'please input Mastodon URL',
	oauth_please_input_correct_server_url: 'check your Mastodon URL',
	oauth_register_app_error_message: 'Something went wrong! please check your Mastodon URL again',
	oauth_confirm_input: 'CONFIRM'
};

const common: Record<string, string> = {
	common_status_visibility_public: 'Public',
	common_status_visibility_unlisted: 'Unlisted',
	common_status_visibility_private: 'Followers-only',
	common_status_visibility_direct: 'Direct',
	common_status_visibility_public_desc: 'Post to public timelines',
	common_status_visibility_unlisted_desc: 'Do not post to public timelines',
	common_status_visibility_private_desc: 'Post to followers only',
	common_status_visibility_direct_desc: 'Post to mentioned users only',
	common_drag_and_drop_to_upload: 'Drag & Drop to upload',
	common_write_your_warning_here: 'Write your warning here',
	common_cancel: 'Cancel',
	common_save: 'Save'
};

const statusCard: Record<string, string> = {
	statusCard_post_new_status_placeholder: 'What is on your mind?',
	statusCard_reply_to_main_status: 'Add a comment...',
	statusCard_reply_to_replier: 'REPLY',
	statusCard_cancel_post: 'CANCEL',
	statusCard_submit_post: 'POST',
	statusCard_show_content: 'SHOW MORE',
	statusCard_hide_content: 'SHOW LESS',
	statusCard_mute_status: 'Mute Post',
	statusCard_mute_user: 'Mute User',
	statusCard_delete_status: 'Delete',
	statusCard_delete_status_confirm: 'Are you sure you want to delete the post?',
	statusCard_do_delete_status_btn: 'DELETE',
	statusCard_cancel_delete_status_btn: 'CANCEL',
	statusCard_mute_status_confirm: 'Are you sure you want to mute the post?',
	statusCard_do_mute_status_btn: 'MUTE',
	statusCard_cancel_mute_status_btn: 'CANCEL',
	statusCard_mute_user_confirm: 'Are you sure you want to mute this user?',
	statusCard_do_mute_user_btn: 'MUTE',
	statusCard_cancel_mute_user_btn: 'CANCEL',
	statusCard_originally_shared_by:
		'Originally shared by {displayName}<span class="at-name">@{atName}</span>',
	statusCard_sensitive_media_alert: 'Hide content <br/> Click to view',
	statusCard_change_visibility: 'Change Visibility',
	statusCard_add_photos: 'Add Photos'
};

const drawer: Record<string, string> = {
	drawer_home: 'Home',
	drawer_public: 'Public',
	drawer_tag: 'Tag',
	drawer_local: 'Local',
	drawer_circles: 'Circles',
	drawer_profile: 'Profile',
	drawer_settings: 'Settings',
	drawer_logout: 'Logout',
	drawer_do_logout_message_confirm: 'Are you sure you want to Logout?',
	drawer_do_logout_message_yes: 'Yes',
	drawer_do_logout_message_no: 'No',
	drawer_to_host_instance: 'Open Current Instance Site',
	drawer_search_input_placeholder: 'Search',
	drawer_search_result_people_label: 'People',
	drawer_search_result_hashtag_label: 'HashTag'
};

const settings: Record<string, string> = {
	settings_general_label: 'General',
	settings_choose_theme: 'Choose Theme:',
	settings_export_theme_color_set: 'export',
	settings_import_theme_color_set: 'import',
	settings_edit_theme_color_set: 'edit',
	settings_delete_theme_color_set: 'delete',
	settings_choose_language: 'Choose Language:',
	settings_use_multi_line_mode: 'Use multi-column layout mode:',
	settings_maximum_number_of_columns_in_multi_line_mode: 'Maximum number of columns in multi-column layout mode:',
	settings_show_sensitive_media_files: 'Always show media marked as sensitive:',
	settings_auto_expand_spoiler_text: 'Always auto expand spoiler text:',
	settings_auto_load_new_status: 'Always auto load new post:',
	settings_post_privacy: 'Post privacy:',
	settings_post_media_as_sensitive: 'Always mark media as sensitive:',
	settings_only_mention_target_user: 'Only mention target user',
	settings_stream_label: 'Stream',
	settings_media_label: 'Media',
	settings_personality_label: 'Personality',
	settings_publishing_label: 'Publishing',
	settings_web_label: 'Web',
	settings_changes_successfully_saved: 'Changes successfully saved!'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: 'You have seen all posts.',
	timeLines_new_message_notice: '{count} new post | {count} new posts',
	timeLines_whats_new_with_you: "What's new with you?"
};

const postStatusDialog: Record<string, string> = {
	post_status_dialog_do_discard_message_confirm: 'Discard this post?',
	post_status_dialog_do_keep_message: 'KEEP',
	post_status_dialog_do_discard_message: 'DISCARD',
	post_status_dialog_text_character_limit_exceed: 'Text character limit of 500 exceeded'
};

const notifications: Record<string, string> = {
	notifications_someone_followed_you: 'followed you',
	notifications_mentioned_you: 'mentioned you',
	notifications_favourited_your_status: 'favourited your status',
	notifications_boosted_your_status: 'boosted your status'
};

const circles: Record<string, string> = {
	circles_title: 'Circles',
	circles_members: 'members',
	circles_create: 'Create Circle',
	circles_createFirst: 'Create Your First Circle',
	circles_createNew: 'Create New Circle',
	circles_circleName: 'Circle Name',
	circles_editCircle: 'Edit Circle',
	circles_delete: 'Delete Circle',
	circles_empty: 'No circles yet. Create a circle to organize your contacts.',
	circles_dropHere: 'Drop here to create a circle',
	circles_addToCircle: 'Add to Circle',
	circles_removeFromCircle: 'Remove from Circle',
	circles_friends: 'Friends',
	circles_family: 'Family'
};

const profile: Record<string, string> = {
	profile_posts: 'Posts',
	profile_replies: 'Replies',
	profile_media: 'Media',
	profile_about: 'About',
	profile_follow: 'Follow',
	profile_following: 'Following',
	profile_unfollow: 'Unfollow',
	profile_blocked: 'Blocked',
	profile_muted: 'Muted',
	profile_posts_label: 'posts',
	profile_followers_label: 'followers',
	profile_following_label: 'following',
	profile_pinned_posts: 'Pinned posts',
	profile_joined: 'Joined',
	profile_edit_profile: 'Edit Profile'
};

/* ------------------------------------------------------------------ */
/* New keys, UI strings the rewrite introduced (English only for now; */
/* the other catalogs fall back to English until translated).          */
/* ------------------------------------------------------------------ */

const drawerNew: Record<string, string> = {
	drawer_notifications: 'Notifications',
	drawer_main_navigation: 'Main navigation',
	drawer_search_placeholder: 'Search Cuckoo.Plus',
	drawer_search_coming_soon: 'Search is coming soon',
	drawer_apps: 'Apps',
	drawer_apps_coming_soon: 'Apps (coming soon)'
};

const statusCardNew: Record<string, string> = {
	statusCard_reply: 'Reply',
	statusCard_boost: 'Boost',
	statusCard_undo_boost: 'Undo boost',
	statusCard_favourite: 'Favourite',
	statusCard_remove_favourite: 'Remove favourite',
	statusCard_copy_link: 'Copy link',
	statusCard_copied: 'Copied',
	statusCard_boosted: 'boosted',
	statusCard_show_content_now: 'Show content',
	statusCard_hide_content_now: 'Hide content',
	statusCard_sensitive_content_click_to_view: 'Sensitive content, click to view',
	statusCard_open_status_detail: 'Open status detail',
	statusCard_posting: 'Posting…',
	statusCard_replying_to: 'Replying to {name}',
	statusCard_close: 'Close',
	statusCard_close_compose_dialog: 'Close compose dialog',
	statusCard_compose_new_post: 'Compose a new post',
	statusCard_close_visibility_options: 'Close visibility options',
	statusCard_attach_media_coming_soon: 'Media upload coming soon',
	statusCard_attach_media_aria: 'Attach media (coming soon)',
	statusCard_add_content_warning: 'Add a content warning'
};

const timeLinesNew: Record<string, string> = {
	timeLines_loading_home: 'Loading your home timeline…',
	timeLines_loading_public: 'Loading the public timeline…',
	timeLines_loading_local: 'Loading your local timeline…',
	timeLines_loading_list: 'Loading this circle timeline…',
	timeLines_empty_home: 'No posts yet. Follow some people to fill your timeline.',
	timeLines_empty_public: 'No public posts to show right now.',
	timeLines_empty_local: 'No local posts to show right now.',
	timeLines_empty_list: 'No posts in this circle yet.',
	timeLines_welcome: 'Sign in with your Fediverse server to get started.',
	timeLines_sign_in: 'Sign in'
};

const settingsNew: Record<string, string> = {
	settings_appearance: 'Appearance',
	settings_appearance_sub: "Pick the app's color preset. Your choice is saved on this device.",
	settings_theme_label: 'Theme',
	settings_language_sub: "The language used for the app's interface. Your choice is saved on this device.",
	settings_timeline: 'Timeline',
	settings_timeline_sub: 'How posts are arranged on timeline pages.',
	settings_multi_line_timeline: 'Multi-line timeline',
	settings_multi_line_timeline_hint:
		'Show posts side by side in several columns when the screen allows it.',
	settings_maximum_columns: 'Maximum columns',
	settings_maximum_columns_hint: 'The most columns the timeline can use in multi-line mode.',
	settings_columns_footnote:
		'Columns available: {columns}. Single-column mode (multi-line off) always centers one column.',
	settings_fewer_columns: 'Fewer columns',
	settings_more_columns: 'More columns',
	settings_max_columns_aria: 'Maximum columns',
	settings_muted: 'Muted',
	settings_muted_sub:
		'Posts and users you muted from their cards. Entries are stored on this device only; server-side muting through your Mastodon account is a follow-up.',
	settings_muted_users: 'Muted users',
	settings_muted_posts: 'Muted posts',
	settings_no_muted_users: 'No muted users. Mute a user from their profile to see them here.',
	settings_no_muted_posts: 'No muted posts. Muting posts from their cards is a follow-up.',
	settings_user_id_label: 'User {id}',
	settings_post_id_label: 'Post {id}',
	settings_unmute: 'Unmute'
};

const oauthNew: Record<string, string> = {
	oauth_sign_in_hint: 'Sign in with your Fediverse account.',
	oauth_please_wait: 'Please wait…',
	oauth_server_url_label: 'Your server URL',
	oauth_sign_in: 'Sign in',
	oauth_something_went_wrong: 'Something went wrong. Please try again.',
	oauth_please_enter_server_url: 'Please enter a server URL.',
	oauth_no_auth_url: 'The server did not return an authorization URL.'
};

const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'reposted your post',
	notifications_plussed_your_status: 'plussed your post',
	notifications_added_you_to_a_circle: 'added you to a circle',
	notifications_poll_ended: 'poll ended',
	notifications_posted_on_your_profile: 'posted on your profile',
	notifications_moved_to: 'moved to @{acct}',
	notifications_moved_to_new_account: 'moved to a new account',
	notifications_has_an_update_for_you: 'has an update for you',
	notifications_open: 'Open notification',
	notifications_loading: 'Loading your notifications…',
	notifications_empty: 'No notifications yet.',
	notifications_failed_to_load: 'Failed to load your notifications.',
	notifications_panel_title: 'Notifications',
	notifications_refresh: 'Refresh',
	notifications_refresh_notifications: 'Refresh notifications',
	notifications_desktop_toggle_title: 'Show browser notifications for new activity',
	notifications_desktop_notifications: 'Desktop notifications',
	notifications_blocked_hint:
		'Blocked by your browser, enable notifications in its settings.',
	notifications_see_all: 'See all',
	notifications_sign_in_to_view: 'Sign in to view your notifications.'
};

const circlesNew: Record<string, string> = {
	circles_sign_in: 'Sign in to manage your circles.',
	circles_page_sub:
		"Group the people you follow, like the old network circles. Each circle has its own timeline of its members' posts.",
	circles_new_circle_placeholder: 'New circle name…',
	circles_new_circle_aria: 'New circle name',
	circles_create_btn: 'Create circle',
	circles_loading: 'Loading your circles…',
	circles_empty_title: 'No circles yet.',
	circles_empty_sub: 'Create one above to gather the people you want to follow together.',
	circles_member_one: '{count} member',
	circles_member_many: '{count} members',
	circles_save_name: 'Save name',
	circles_rename_circle: 'Rename circle',
	circles_delete_circle_btn: 'Delete circle',
	circles_delete_confirm:
		'Delete circle "{title}"? Its members are not removed from your network, only from this circle.',
	circles_failed_to_load: 'Failed to load your circles.',
	circles_could_not_create: 'Could not create the circle.',
	circles_could_not_rename: 'Could not rename the circle.',
	circles_could_not_delete: 'Could not delete the circle.',
	circles_back_to_circles: 'Back to circles',
	circles_members_section: 'Members',
	circles_add_by_handle_placeholder: 'Add by handle, e.g. user@instance…',
	circles_add_handle_aria: 'Account handle to add',
	circles_add_btn: 'Add',
	circles_no_members: 'No members yet. Add someone by their handle above.',
	circles_remove_member_aria: 'Remove @{acct} from circle',
	circles_posts_section: 'Posts',
	circles_loading_circle: 'Loading this circle…',
	circles_failed_to_load_circle: 'Failed to load this circle.',
	circles_could_not_remove_member: 'Could not remove the member.',
	circles_could_not_add_member: 'Could not add that member.',
	circles_already_in_circle: '@{acct} is already in this circle.'
};

const profileNew: Record<string, string> = {
	profile_sign_in: 'Sign in to view profiles.',
	profile_loading: 'Loading @{acct}…',
	profile_failed_to_load: 'Failed to load @{acct}.',
	profile_mute: 'Mute',
	profile_unmute: 'Unmute',
	profile_no_posts: 'No posts yet.',
	profile_could_not_update_follow: 'Could not update follow status.'
};

export default {
	...oauth,
	...common,
	...statusCard,
	...timeLines,
	...drawer,
	...settings,
	...postStatusDialog,
	...notifications,
	...circles,
	...profile,
	...drawerNew,
	...statusCardNew,
	...timeLinesNew,
	...settingsNew,
	...oauthNew,
	...notificationsNew,
	...circlesNew,
	...profileNew
};