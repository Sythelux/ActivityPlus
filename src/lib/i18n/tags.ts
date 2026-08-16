/**
 * Message key registry, ported from the old Vue app's
 * `src.bak/constant/i18n.ts` (`I18nTags`). Each entry maps a descriptive
 * name to the FLAT catalog key (e.g. `I18nTags.drawer.home` → `'drawer_home'`).
 * The catalog key names are kept identical to the old app so the six message
 * catalogs map 1:1.
 *
 * New keys added since the port (UI strings the rewrite introduced that the
 * old app did not have) follow the same flat per-namespace naming, e.g.
 * `statusCard_reply`, `timeLines_loading_home`, `settings_appearance`.
 */
export const I18nTags = {
	common: {
		status_visibility_public: 'common_status_visibility_public',
		status_visibility_private: 'common_status_visibility_private',
		status_visibility_unlisted: 'common_status_visibility_unlisted',
		status_visibility_direct: 'common_status_visibility_direct',
		status_visibility_public_desc: 'common_status_visibility_public_desc',
		status_visibility_private_desc: 'common_status_visibility_private_desc',
		status_visibility_unlisted_desc: 'common_status_visibility_unlisted_desc',
		status_visibility_direct_desc: 'common_status_visibility_direct_desc',
		drag_and_drop_to_upload: 'common_drag_and_drop_to_upload',
		write_your_warning_here: 'common_write_your_warning_here',
		cancel: 'common_cancel',
		save: 'common_save'
	},

	statusCard: {
		post_new_status_placeholder: 'statusCard_post_new_status_placeholder',
		reply_to_replier: 'statusCard_reply_to_replier',
		reply_to_main_status: 'statusCard_reply_to_main_status',
		cancel_post: 'statusCard_cancel_post',
		submit_post: 'statusCard_submit_post',
		show_content: 'statusCard_show_content',
		hide_content: 'statusCard_hide_content',
		mute_status: 'statusCard_mute_status',
		mute_user: 'statusCard_mute_user',
		delete_status: 'statusCard_delete_status',
		delete_status_confirm: 'statusCard_delete_status_confirm',
		do_delete_status_btn: 'statusCard_do_delete_status_btn',
		cancel_delete_status_btn: 'statusCard_cancel_delete_status_btn',
		originally_shared_by: 'statusCard_originally_shared_by',
		sensitive_media_alert: 'statusCard_sensitive_media_alert',
		change_visibility: 'statusCard_change_visibility',
		add_photos: 'statusCard_add_photos',
		mute_status_confirm: 'statusCard_mute_status_confirm',
		do_mute_status_btn: 'statusCard_do_mute_status_btn',
		cancel_mute_status_btn: 'statusCard_cancel_mute_status_btn',
		mute_user_confirm: 'statusCard_mute_user_confirm',
		do_mute_user_btn: 'statusCard_do_mute_user_btn',
		cancel_mute_user_btn: 'statusCard_cancel_mute_user_btn',

		// New keys for the action bar / dialog (current rewrite wording).
		reply: 'statusCard_reply',
		boost: 'statusCard_boost',
		undo_boost: 'statusCard_undo_boost',
		favourite: 'statusCard_favourite',
		remove_favourite: 'statusCard_remove_favourite',
		copy_link: 'statusCard_copy_link',
		copied: 'statusCard_copied',
		boosted: 'statusCard_boosted',
		show_content_now: 'statusCard_show_content_now',
		hide_content_now: 'statusCard_hide_content_now',
		sensitive_content_click_to_view: 'statusCard_sensitive_content_click_to_view',
		open_status_detail: 'statusCard_open_status_detail',
		posting: 'statusCard_posting',
		replying_to: 'statusCard_replying_to',
		close: 'statusCard_close',
		close_compose_dialog: 'statusCard_close_compose_dialog',
		compose_new_post: 'statusCard_compose_new_post',
		close_visibility_options: 'statusCard_close_visibility_options',
		attach_media_coming_soon: 'statusCard_attach_media_coming_soon',
		attach_media_aria: 'statusCard_attach_media_aria',
		add_content_warning: 'statusCard_add_content_warning'
	},

	timeLines: {
		no_load_more_status_notice: 'timeLines_no_load_more_status_notice',
		new_message_notice: 'timeLines_new_message_notice',
		whats_new_with_you: 'timeLines_whats_new_with_you',

		// New keys: loading / empty hints per timeline kind + welcome block.
		loading_home: 'timeLines_loading_home',
		loading_public: 'timeLines_loading_public',
		loading_local: 'timeLines_loading_local',
		loading_list: 'timeLines_loading_list',
		empty_home: 'timeLines_empty_home',
		empty_public: 'timeLines_empty_public',
		empty_local: 'timeLines_empty_local',
		empty_list: 'timeLines_empty_list',
		welcome: 'timeLines_welcome',
		sign_in: 'timeLines_sign_in'
	},

	drawer: {
		home: 'drawer_home',
		public: 'drawer_public',
		tag: 'drawer_tag',
		local: 'drawer_local',
		circles: 'drawer_circles',
		profile: 'drawer_profile',
		settings: 'drawer_settings',
		logout: 'drawer_logout',
		do_logout_message_confirm: 'drawer_do_logout_message_confirm',
		do_logout_message_yes: 'drawer_do_logout_message_yes',
		do_logout_message_no: 'drawer_do_logout_message_no',
		toHostInstance: 'drawer_to_host_instance',
		search_input_placeholder: 'drawer_search_input_placeholder',
		search_result_people_label: 'drawer_search_result_people_label',
		search_result_hashtag_label: 'drawer_search_result_hashtag_label',

		// New keys: nav item + top bar bits the rewrite added.
		notifications: 'drawer_notifications',
		main_navigation: 'drawer_main_navigation',
		search_placeholder: 'drawer_search_placeholder',
		search_coming_soon: 'drawer_search_coming_soon',
		apps: 'drawer_apps',
		apps_coming_soon: 'drawer_apps_coming_soon'
	},

	settings: {
		general_label: 'settings_general_label',
		choose_theme: 'settings_choose_theme',
		export_theme_color_set: 'settings_export_theme_color_set',
		import_theme_color_set: 'settings_import_theme_color_set',
		edit_theme_color_set: 'settings_edit_theme_color_set',
		delete_theme_color_set: 'settings_delete_theme_color_set',
		choose_language: 'settings_choose_language',
		use_multi_line_mode: 'settings_use_multi_line_mode',
		maximum_number_of_columns_in_multi_line_mode: 'settings_maximum_number_of_columns_in_multi_line_mode',
		show_sensitive_media_files: 'settings_show_sensitive_media_files',
		auto_expand_spoiler_text: 'settings_auto_expand_spoiler_text',
		auto_load_new_status: 'settings_auto_load_new_status',
		post_privacy: 'settings_post_privacy',
		post_media_as_sensitive: 'settings_post_media_as_sensitive',
		only_mention_target_user: 'settings_only_mention_target_user',
		stream_label: 'settings_stream_label',
		media_label: 'settings_media_label',
		publishing_label: 'settings_publishing_label',
		personality_label: 'settings_personality_label',
		web_label: 'settings_web_label',
		changes_successfully_saved: 'settings_changes_successfully_saved',

		// New keys: current settings page wording.
		appearance: 'settings_appearance',
		appearance_sub: 'settings_appearance_sub',
		theme_label: 'settings_theme_label',
		language_sub: 'settings_language_sub',
		timeline: 'settings_timeline',
		timeline_sub: 'settings_timeline_sub',
		multi_line_timeline: 'settings_multi_line_timeline',
		multi_line_timeline_hint: 'settings_multi_line_timeline_hint',
		maximum_columns: 'settings_maximum_columns',
		maximum_columns_hint: 'settings_maximum_columns_hint',
		columns_footnote: 'settings_columns_footnote',
		fewer_columns: 'settings_fewer_columns',
		more_columns: 'settings_more_columns',
		max_columns_aria: 'settings_max_columns_aria',
		muted: 'settings_muted',
		muted_sub: 'settings_muted_sub',
		muted_users: 'settings_muted_users',
		muted_posts: 'settings_muted_posts',
		no_muted_users: 'settings_no_muted_users',
		no_muted_posts: 'settings_no_muted_posts',
		user_id_label: 'settings_user_id_label',
		post_id_label: 'settings_post_id_label',
		unmute: 'settings_unmute'
	},

	header: {},

	home: {},

	oauth: {
		form_brand: 'oauth_form_brand',
		login_hint: 'oauth_login_hint',
		server_input_label: 'oauth_server_input_label',
		please_input_server_url: 'oauth_please_input_server_url',
		please_input_correct_server_url: 'oauth_please_input_correct_server_url',
		register_app_error_message: 'oauth_register_app_error_message',
		confirm_input: 'oauth_confirm_input',

		// New keys: current login page wording.
		sign_in_hint: 'oauth_sign_in_hint',
		please_wait: 'oauth_please_wait',
		server_url_label: 'oauth_server_url_label',
		sign_in: 'oauth_sign_in',
		something_went_wrong: 'oauth_something_went_wrong',
		please_enter_server_url: 'oauth_please_enter_server_url',
		no_auth_url: 'oauth_no_auth_url'
	},

	postStatusDialog: {
		do_discard_message_confirm: 'post_status_dialog_do_discard_message_confirm',
		do_keep_message: 'post_status_dialog_do_keep_message',
		do_discard_message: 'post_status_dialog_do_discard_message',
		text_character_limit_exceed: 'post_status_dialog_text_character_limit_exceed'
	},

	notifications: {
		someone_followed_you: 'notifications_someone_followed_you',
		mentioned_you: 'notifications_mentioned_you',
		boosted_your_status: 'notifications_boosted_your_status',
		favourited_your_status: 'notifications_favourited_your_status',

		// New keys: the the old network verb lines the rewrite uses.
		reposted_your_status: 'notifications_reposted_your_status',
		plussed_your_status: 'notifications_plussed_your_status',
		added_you_to_a_circle: 'notifications_added_you_to_a_circle',
		poll_ended: 'notifications_poll_ended',
		posted_on_your_profile: 'notifications_posted_on_your_profile',
		moved_to: 'notifications_moved_to',
		moved_to_new_account: 'notifications_moved_to_new_account',
		has_an_update_for_you: 'notifications_has_an_update_for_you',
		open: 'notifications_open',
		loading: 'notifications_loading',
		empty: 'notifications_empty',
		failed_to_load: 'notifications_failed_to_load',
		panel_title: 'notifications_panel_title',
		refresh: 'notifications_refresh',
		refresh_notifications: 'notifications_refresh_notifications',
		desktop_toggle_title: 'notifications_desktop_toggle_title',
		desktop_notifications: 'notifications_desktop_notifications',
		blocked_hint: 'notifications_blocked_hint',
		see_all: 'notifications_see_all',
		sign_in_to_view: 'notifications_sign_in_to_view'
	},

	circles: {
		title: 'circles_title',
		members: 'circles_members',
		create: 'circles_create',
		createFirst: 'circles_createFirst',
		createNew: 'circles_createNew',
		circleName: 'circles_circleName',
		editCircle: 'circles_editCircle',
		delete: 'circles_delete',
		empty: 'circles_empty',
		dropHere: 'circles_dropHere',
		addToCircle: 'circles_addToCircle',
		removeFromCircle: 'circles_removeFromCircle',
		friends: 'circles_friends',
		family: 'circles_family',

		// New keys: current circles page wording.
		sign_in: 'circles_sign_in',
		page_sub: 'circles_page_sub',
		new_circle_placeholder: 'circles_new_circle_placeholder',
		new_circle_aria: 'circles_new_circle_aria',
		create_btn: 'circles_create_btn',
		loading: 'circles_loading',
		empty_title: 'circles_empty_title',
		empty_sub: 'circles_empty_sub',
		member_one: 'circles_member_one',
		member_many: 'circles_member_many',
		save_name: 'circles_save_name',
		rename_circle: 'circles_rename_circle',
		delete_circle_btn: 'circles_delete_circle_btn',
		delete_confirm: 'circles_delete_confirm',
		failed_to_load: 'circles_failed_to_load',
		could_not_create: 'circles_could_not_create',
		could_not_rename: 'circles_could_not_rename',
		could_not_delete: 'circles_could_not_delete',

		// New keys: circle detail page.
		back_to_circles: 'circles_back_to_circles',
		members_section: 'circles_members_section',
		add_by_handle_placeholder: 'circles_add_by_handle_placeholder',
		add_handle_aria: 'circles_add_handle_aria',
		add_btn: 'circles_add_btn',
		no_members: 'circles_no_members',
		remove_member_aria: 'circles_remove_member_aria',
		posts_section: 'circles_posts_section',
		loading_circle: 'circles_loading_circle',
		failed_to_load_circle: 'circles_failed_to_load_circle',
		could_not_remove_member: 'circles_could_not_remove_member',
		could_not_add_member: 'circles_could_not_add_member',
		already_in_circle: 'circles_already_in_circle'
	},

	profile: {
		posts: 'profile_posts',
		replies: 'profile_replies',
		media: 'profile_media',
		about: 'profile_about',
		follow: 'profile_follow',
		following: 'profile_following',
		unfollow: 'profile_unfollow',
		blocked: 'profile_blocked',
		muted: 'profile_muted',
		posts_label: 'profile_posts_label',
		followers_label: 'profile_followers_label',
		following_label: 'profile_following_label',
		pinned_posts: 'profile_pinned_posts',
		joined: 'profile_joined',
		edit_profile: 'profile_edit_profile',

		// New keys: current profile page wording.
		sign_in: 'profile_sign_in',
		loading: 'profile_loading',
		failed_to_load: 'profile_failed_to_load',
		mute: 'profile_mute',
		unmute: 'profile_unmute',
		no_posts: 'profile_no_posts',
		could_not_update_follow: 'profile_could_not_update_follow'
	}
} as const;

export type I18nKey = (typeof I18nTags)[keyof typeof I18nTags][keyof (typeof I18nTags)[keyof typeof I18nTags]];