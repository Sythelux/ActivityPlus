/**
 * English message catalog, ported 1:1 from `src.bak/i18n/en.ts` (keys are
 * the FLAT `I18nTags` values, so catalogs map 1:1). Appended at the bottom:
 * new keys for UI strings the rewrite introduced (same per-namespace flat
 * naming). Locales without a key fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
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
	drawer_lists: 'Lists',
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
	lists_title: 'Lists',
	lists_members: 'members',
	lists_create: 'Create List',
	lists_createFirst: 'Create Your First List',
	lists_createNew: 'Create New List',
	lists_listName: 'List Name',
	lists_editList: 'Edit List',
	lists_delete: 'Delete List',
	lists_empty: 'No lists yet. Create a list to organize your contacts.',
	lists_dropHere: 'Drop here to create a list',
	lists_addToList: 'Add to List',
	lists_removeFromList: 'Remove from List',
	lists_friends: 'Friends',
	lists_family: 'Family'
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
	drawer_search_placeholder: 'Search Fediverse',
	drawer_search_coming_soon: 'Search is coming soon',
	drawer_apps: 'Apps',
	drawer_apps_coming_soon: 'Apps (coming soon)',
	drawer_communities: 'Communities'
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
	statusCard_add_content_warning: 'Add a content warning',

	// Issue #53 polish: visibility, comments, media, menu, flip, people.
	statusCard_visibility_public: 'Shared publicly',
	statusCard_visibility_unlisted: 'Shared quietly',
	statusCard_visibility_private: 'Shared with followers',
	statusCard_visibility_direct: 'Shared with mentioned',
	statusCard_edited: '(edited)',
	statusCard_add_a_comment: 'Add a comment…',
	statusCard_post_comment: 'Post comment',
	statusCard_cancel_comment: 'Cancel',
	statusCard_comment_posting: 'Posting…',
	statusCard_n_comments: '1 comment | {count} comments',
	statusCard_view_all_comments: 'View all {count} comments →',
	statusCard_loading_comments: 'Loading comments…',
	statusCard_no_comments_yet: 'No comments yet.',
	statusCard_comments_aria: 'Comments',
	statusCard_alt: 'Alt',
	statusCard_alt_text: 'Alt text',
	statusCard_no_alt: 'No alt',
	statusCard_no_alt_tooltip: 'This image has no description',
	statusCard_no_alt_tooltip_own: 'This image has no description, add one',
	statusCard_hide_again: 'Hide again',
	statusCard_more_media: '+{count}',
	statusCard_more_media_title: '{count} more media',
	statusCard_media_counter: '{current} / {total}',
	statusCard_prev_image: 'Previous image',
	statusCard_next_image: 'Next image',
	statusCard_prev_post: 'Previous post',
	statusCard_next_post: 'Next post',
	statusCard_more_options: 'More options',
	statusCard_menu_edit: 'Edit',
	statusCard_menu_delete: 'Delete',
	statusCard_menu_mute: 'Mute',
	statusCard_menu_block: 'Block',
	statusCard_menu_report: 'Report',
	statusCard_confirm_delete: 'Are you sure you want to delete this post?',
	statusCard_bookmark_aria: 'Bookmark',
	statusCard_open_profile: 'Open profile',
	statusCard_copy_name: 'Copy name',
	statusCard_copy_handle: 'Copy handle',
	statusCard_copy_full_handle: 'Copy full Fediverse handle',
	statusCard_write_post_mentioning: 'Write a post mentioning them',
	statusCard_also_related: 'Also related:',
	statusCard_hashtag_flip_aria: 'Show more under #{tag}',
	statusCard_close_hashtag_view: 'Close hashtag view',
	statusCard_hashtag_view: 'Hashtag view',
	statusCard_hashtag_loading: 'Loading…',
	statusCard_hashtag_empty: 'No posts under #{tag} yet.',
	statusCard_open_media: 'Open image',
	statusCard_open_media_desc: 'Open image: {desc}',
	statusCard_delete_success: 'Post deleted',
	statusCard_mute_success: 'Post muted',
	statusCard_unmute_success: 'Unmuted',
	statusCard_block_success: 'Account blocked',
	statusCard_action_failed: 'Action failed',

	// Visual-review fixes (#53 round 3).
	statusCard_boosted_by: 'Boosted by {displayName} <span class="at-name">@{atName}</span>',
	statusCard_menu_unmute: 'Unmute',
	statusCard_menu_copy_link: 'Copy post link',
	statusCard_menu_bookmark: 'Bookmark',
	statusCard_menu_unbookmark: 'Remove bookmark',
	statusCard_menu_open_in_new_tab: 'Open in new tab',
	statusCard_link_copied: 'Post link copied'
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
	timeLines_sign_in: 'Sign in',
	timeLines_load_more_failed: 'Could not load older posts.',
	timeLines_load_more_retry: 'Try again'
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
	settings_unmute: 'Unmute',
	settings_page_sub: 'Your preferences. Everything here is saved on this device.',
	settings_group_providers: 'Group providers',
	settings_group_providers_sub: 'Servers that host groups, or single group handles. They fill the suggestions on the Groups page. Stored on this device.',
	settings_group_provider_placeholder: 'Server domain or group handle, e.g. example.org',
	settings_group_provider_add: 'Add',
	settings_group_provider_remove: 'Remove',
	settings_no_group_providers: 'No group providers yet.'
};

const oauthNew: Record<string, string> = {
	oauth_sign_in_hint: 'Sign in with your Fediverse account.',
	oauth_please_wait: 'Please wait…',
	oauth_server_url_label: 'Your server URL',
	oauth_sign_in: 'Sign in',
	oauth_something_went_wrong: 'Something went wrong. Please try again.',
	oauth_please_enter_server_url: 'Please enter a server URL.',
	oauth_no_auth_url: 'The server did not return an authorization URL.',
	oauth_scopes_declined:
		"Can't log you in, this app requested these scopes: {scopes}. Your server declined them."
};

const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'reposted your post',
	notifications_plussed_your_status: 'plussed your post',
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
	lists_sign_in: 'Sign in to manage your lists.',
	lists_page_sub:
		"Gather the people you follow into lists, each one a small circle of its own, with a timeline of just their posts.",
	lists_new_list_placeholder: 'New list name…',
	lists_new_list_aria: 'New list name',
	lists_create_btn: 'Create list',
	lists_loading: 'Loading your lists…',
	lists_empty_title: 'No lists yet.',
	lists_empty_sub: 'Create one above to gather the people you want to follow together.',
	lists_member_one: '{count} member',
	lists_member_many: '{count} members',
	lists_save_name: 'Save name',
	lists_rename_list: 'Rename list',
	lists_delete_list_btn: 'Delete list',
	lists_delete_confirm:
		'Delete list "{title}"? Its members are not removed from your network, only from this list.',
	lists_failed_to_load: 'Failed to load your lists.',
	lists_could_not_create: 'Could not create the list.',
	lists_could_not_rename: 'Could not rename the list.',
	lists_could_not_delete: 'Could not delete the list.',
	lists_back_to_lists: 'Back to lists',
	lists_members_section: 'Members',
	lists_add_by_handle_placeholder: 'Add by handle, e.g. user@instance…',
	lists_add_handle_aria: 'Account handle to add',
	lists_add_btn: 'Add',
	lists_no_members: 'No members yet. Add someone by their handle above.',
	lists_remove_member_aria: 'Remove @{acct} from list',
	lists_loading_list: 'Loading this list…',
	lists_failed_to_load_list: 'Failed to load this list.',
	lists_could_not_remove_member: 'Could not remove the member.',
	lists_could_not_add_member: 'Could not add that member.',
	lists_already_in_list: '@{acct} is already in this list.',
	lists_editor_people: 'People you follow',
	lists_editor_hint: 'Drag people to your lists to follow and share',
	lists_editor_selected: '{count} selected',
	lists_editor_no_following: 'You are not following anyone yet.',
	lists_editor_loading_people: 'Loading people…',
	lists_editor_could_not_add: 'Could not add people to {title}.',
	lists_create_dialog_title: 'New list',
	lists_create_empty: 'Create empty list',
	lists_create_with_people: 'Create list with {count} person | Create list with {count} people',
	lists_picker_add: 'Add',
	lists_picker_create_new: 'Create new list',
	lists_picker_in_many: '{count} lists',
	lists_picker_create_btn: 'Create',
	lists_menubar_more: 'More',
	lists_menubar_more_title: 'All lists',
	lists_menubar_list_title: 'List: {title}'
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

const communitiesNew: Record<string, string> = {
	groups_title: 'Groups',
	groups_sign_in: 'Sign in to browse groups.',
	groups_discover_head: 'Groups · Discover',
	groups_find_a_group: 'Find a group',
	groups_create_group: 'Create group',
	groups_create_group_hint: 'Creating groups is not supported on this server.',
	groups_search_placeholder: 'Search by group handle, e.g. books@example.org',
	groups_search_aria: 'Group handle to search',
	groups_search_btn: 'Search',
	groups_searching: 'Searching…',
	groups_working: 'Working…',
	groups_not_found: 'No group found at @{acct}.',
	groups_recommended_label: 'Suggested',
	groups_recommended_hint: 'From your group providers, pick one to open it.',
	groups_result_label: 'Result',
	groups_join_btn: 'Join',
	groups_leave_btn: 'Leave',
	groups_joined: 'Joined',
	groups_public: 'Public',
	groups_posts_count: '{count} post | {count} posts',
	groups_member_one: '{count} member',
	groups_member_many: '{count} members',
	groups_view_group: 'View',
	groups_explainer_title: 'How groups work',
	groups_explainer_body:
		'Groups are Fediverse group actors. Joining a group follows it; posting to it means mentioning @group@domain in a public post. The group then shares the post with all its members.',
	groups_loading: 'Loading this group…',
	groups_failed_to_load: 'Failed to load this group.',
	groups_could_not_update_join: 'Could not update join status.',
	groups_back_to_groups: 'Back to groups',
	groups_posts_section: 'Posts',
	groups_empty_timeline: 'No posts in this group yet.',
	groups_post_by_mentioning: 'Post here by mentioning @{acct} in a public post.',
	groups_members_section: 'Members',
	groups_post_placeholder: 'Post to this group…',
	groups_no_providers_hint: 'Add group providers in Settings to see suggestions here.',
	groups_loading_suggestions: 'Loading suggestions…',
	groups_open_settings: 'Open Settings',
	groups_no_matches: 'No groups match “{term}”.',
	groups_menubar_more: 'More',
	groups_menubar_more_title: 'Discover groups',
	groups_menubar_group_title: 'Group: {name}',
	groups_search_community: 'Search community',
	groups_search_community_aria: 'Filter posts in this group',
	groups_see_all: 'See all',
	groups_show_less: 'Show less',
	groups_join_to_post: 'Join this community to post or comment',
	groups_mine_title: 'My groups',
	groups_mine_head: 'Groups · My groups',
	groups_mine_hint:
		'Every group you have joined. Joining a group follows its group actor, so it shows up here wherever the group is hosted.',
	groups_mine_loading: 'Loading your groups…',
	groups_mine_filter_placeholder: 'Filter by name or handle',
	groups_mine_filter_aria: 'Filter your groups by name or handle',
	groups_mine_empty: 'You have not joined any groups yet.',
	groups_mine_empty_hint:
		'A group is an account you follow, so it appears here whether it lives on this server or another one. Join one and it will be here, and it will still be here the next time you sign in.',
	groups_mine_browse_suggested: 'Browse suggested groups',
	groups_suggested_head: 'Groups · Suggested',
	groups_servers_title: 'Servers',
	groups_servers_head: 'Groups · Servers',
	groups_server_title: 'Groups on {domain}',
	groups_server_empty: 'You have not joined any group on {domain}.',
	groups_menubar_mine: 'My groups',
	groups_menubar_mine_title: 'The groups you have joined',
	groups_menubar_suggested: 'Suggested',
	groups_menubar_suggested_title: 'Find and join new groups',
	groups_menubar_server_title: 'Your groups on {domain}',
	groups_recheck: 'Re-check',
	groups_recheck_title: 'Ask the group server whether this is still a group',
	groups_recheck_running: 'Re-checking…',
	groups_recheck_none: 'Nothing to re-check.'
};

const adminNew: Record<string, string> = {
	admin_title: 'Admin Panel',
	admin_forbidden: 'Access denied, admin only.',
	admin_forbidden_hint: 'Your account does not have admin privileges on this instance.',
	admin_sign_in_hint: 'Sign in with an admin account to manage this instance.',
	admin_sign_in: 'Sign in',
	admin_tab_accounts: 'Accounts',
	admin_tab_instance: 'Instance',
	admin_tab_features: 'Features',
	admin_accounts_search_placeholder: 'Search accounts…',
	admin_accounts_search_aria: 'Search accounts',
	admin_accounts_search_btn: 'Search',
	admin_accounts_role: 'Role',
	admin_accounts_locked: 'Locked',
	admin_accounts_suspend: 'Suspend',
	admin_accounts_unsuspend: 'Unsuspend',
	admin_accounts_loading: 'Loading accounts…',
	admin_accounts_empty: 'No accounts found.',
	admin_accounts_failed: 'Failed to load accounts.',
	admin_instance_title: 'Instance Settings',
	admin_instance_registrations: 'Allow registrations',
	admin_instance_approval: 'Require approval for new accounts',
	admin_instance_save: 'Save',
	admin_instance_saved: 'Instance settings saved.',
	admin_instance_failed: 'Failed to save instance settings.',
	admin_instance_loading: 'Loading instance…',
	admin_features_title: 'Feature Toggles',
	admin_features_hint: 'Toggle instance features. Changes are applied via the admin API.',
	admin_features_failed: 'Failed to update feature toggle.',
	admin_locked_toggle: 'Lock account (require approval for new followers)',
	admin_locked_hint: 'When locked, follow requests need your approval.',
	admin_insufficient_scope: 'Your admin token is missing permissions.',
	admin_insufficient_scope_hint:
		'You logged in before admin permissions were added. Please log out and log in again to grant the admin scope, then the accounts list will load.',
	admin_relogin: 'Log out and log in again'
};

/* Explore / What's Hot (issue #49). */
const exploreNew: Record<string, string> = {
	explore_title: 'Explore',
	explore_sign_in: 'Sign in to explore the Fediverse.',
	explore_loading: 'Loading discovery…',
	explore_empty: 'Nothing to show here yet.',
	explore_hot_title: "What's Hot",
	explore_hot_sub:
		'Popular posts, ranked right here on your device, engagement, conversation, recency, and a diversity pass so the same voices do not dominate.',
	explore_hot_loading: 'Finding what is hot…',
	explore_hot_empty: 'No hot posts to show right now.',
	explore_hot_source_server: "Ranked from this server's trending posts.",
	explore_hot_source_synth:
		'This server has no trending-posts endpoint, hot posts were synthesized from the public timelines.',
	explore_tags_title: 'Trending tags',
	explore_tags_sub: 'What people are talking about, with the last 7 days of use.',
	explore_tags_loading: 'Loading trending tags…',
	explore_tags_empty: 'No trending tags on this server.',
	explore_tags_select_hint: 'Pick a tag to see its timeline.',
	explore_tags_history_empty: 'No history yet',
	explore_tags_uses: '{count} use | {count} uses',
	explore_tag_timeline_loading: 'Loading the tag timeline…',
	explore_tag_timeline_empty: 'No posts with this tag yet.',
	explore_people_title: 'People',
	explore_people_sub: 'Accounts you might want to follow.',
	explore_people_loading: 'Loading people…',
	explore_people_empty: 'No suggestions right now.',
	explore_people_source_suggestions: 'Suggestions from this server.',
	explore_people_source_directory:
		'Suggestions are unavailable here, showing the profile directory instead.',
	explore_people_you_know: '{count} person you know | {count} people you know',
	explore_groups_title: 'Suggested groups',
	explore_groups_sub: 'Groups from your providers, join the conversation.',
	explore_groups_empty: 'No group suggestions yet. Add group providers in Settings.',
	explore_groups_open_settings: 'Open Settings',
	explore_links_title: 'Trending links',
	explore_links_sub: 'Stories people are sharing across the Fediverse.',
	explore_links_loading: 'Loading trending links…',
	explore_links_empty: 'No trending links to show right now.',
	explore_links_source_server: "From this server's trending links.",
	explore_links_source_synth:
		'This server has no trending-links endpoint, links were aggregated from public posts.',
	explore_links_shares: '{count} share | {count} shares',
	explore_trending: 'Trending',
	explore_see_all: 'See all',
	explore_tile_discover: 'Discover the Fediverse',
	explore_tile_discover_sub: 'See what people are talking about right now.',
	explore_tile_verify: 'Verify your identity',
	explore_tile_verify_sub: 'Add profile fields so others know it is really you.',
	explore_tile_move: 'Move without losing followers',
	explore_tile_move_sub: 'Redirect your old account here and keep your followers.',
	explore_rate_limited:
		'The server is rate-limiting requests, showing what we already have. We will try again shortly.',
	explore_rate_limited_empty:
		'The server is rate-limiting requests. Nothing to show yet, try again in a minute.'
};

const eventsNew: Record<string, string> = {
	events_title: 'Events',
	events_page_sub: 'Browse and join events on the Fediverse.',
	events_loading: 'Checking for events support…',
	events_empty_title: 'No events yet.',
	events_empty_sub: 'Events from your Mobilizon instance will appear here.',
	events_unsupported_title: 'Events are not available here.',
	events_unsupported_sub:
		'Your server does not host events. Events are available on Mobilizon instances.',
	events_unsupported_hint: 'Events are unsupported on Mastodon, visible on Mobilizon'
};

const navNew: Record<string, string> = {
	nav_profile_sign_in: 'Sign in to view your profile',
	nav_coming_soon: 'Coming soon'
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
	...profileNew,
	...communitiesNew,
	...adminNew,
	...exploreNew,
	...eventsNew,
	...navNew
};
