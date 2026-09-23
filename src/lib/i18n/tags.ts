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
		lists: 'drawer_lists',
		communities: 'drawer_communities',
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
		unmute: 'settings_unmute',
		page_sub: 'settings_page_sub',
		group_providers: 'settings_group_providers',
		group_providers_sub: 'settings_group_providers_sub',
		group_provider_placeholder: 'settings_group_provider_placeholder',
		group_provider_add: 'settings_group_provider_add',
		group_provider_remove: 'settings_group_provider_remove',
		no_group_providers: 'settings_no_group_providers'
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
		no_auth_url: 'oauth_no_auth_url',
		scopes_declined: 'oauth_scopes_declined'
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

		// New keys: the classic verb lines the rewrite uses.
		reposted_your_status: 'notifications_reposted_your_status',
		plussed_your_status: 'notifications_plussed_your_status',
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

	lists: {
		title: 'lists_title',
		members: 'lists_members',
		create: 'lists_create',
		createFirst: 'lists_createFirst',
		createNew: 'lists_createNew',
		listName: 'lists_listName',
		editList: 'lists_editList',
		delete: 'lists_delete',
		empty: 'lists_empty',
		dropHere: 'lists_dropHere',
		addToList: 'lists_addToList',
		removeFromList: 'lists_removeFromList',
		friends: 'lists_friends',
		family: 'lists_family',

		// New keys: current circles page wording.
		sign_in: 'lists_sign_in',
		page_sub: 'lists_page_sub',
		new_list_placeholder: 'lists_new_list_placeholder',
		new_list_aria: 'lists_new_list_aria',
		create_btn: 'lists_create_btn',
		loading: 'lists_loading',
		empty_title: 'lists_empty_title',
		empty_sub: 'lists_empty_sub',
		member_one: 'lists_member_one',
		member_many: 'lists_member_many',
		save_name: 'lists_save_name',
		rename_list: 'lists_rename_list',
		delete_list_btn: 'lists_delete_list_btn',
		delete_confirm: 'lists_delete_confirm',
		failed_to_load: 'lists_failed_to_load',
		could_not_create: 'lists_could_not_create',
		could_not_rename: 'lists_could_not_rename',
		could_not_delete: 'lists_could_not_delete',

		// New keys: circle detail page.
		back_to_lists: 'lists_back_to_lists',
		members_section: 'lists_members_section',
		add_by_handle_placeholder: 'lists_add_by_handle_placeholder',
		add_handle_aria: 'lists_add_handle_aria',
		add_btn: 'lists_add_btn',
		no_members: 'lists_no_members',
		remove_member_aria: 'lists_remove_member_aria',
		loading_list: 'lists_loading_list',
		failed_to_load_list: 'lists_failed_to_load_list',
		could_not_remove_member: 'lists_could_not_remove_member',
		could_not_add_member: 'lists_could_not_add_member',
		already_in_list: 'lists_already_in_list',

		// New keys: list editor (drag & drop) + list picker (docs/Animations.md).
		editor_people: 'lists_editor_people',
		editor_hint: 'lists_editor_hint',
		editor_selected: 'lists_editor_selected',
		editor_no_following: 'lists_editor_no_following',
		editor_loading_people: 'lists_editor_loading_people',
		editor_could_not_add: 'lists_editor_could_not_add',
		create_dialog_title: 'lists_create_dialog_title',
		create_empty: 'lists_create_empty',
		create_with_people: 'lists_create_with_people',
		picker_add: 'lists_picker_add',
		picker_create_new: 'lists_picker_create_new',
		picker_in_many: 'lists_picker_in_many',
		picker_create_btn: 'lists_picker_create_btn',

		// New keys: home menubar list tabs (shell wiring).
		menubar_more: 'lists_menubar_more',
		menubar_more_title: 'lists_menubar_more_title',
		menubar_list_title: 'lists_menubar_list_title'
	},

	groups: {
		title: 'groups_title',
		sign_in: 'groups_sign_in',
		discover: 'groups_discover',
		page_sub: 'groups_page_sub',
		search_placeholder: 'groups_search_placeholder',
		search_aria: 'groups_search_aria',
		search_btn: 'groups_search_btn',
		searching: 'groups_searching',
		not_found: 'groups_not_found',
		recommended_label: 'groups_recommended_label',
		recommended_hint: 'groups_recommended_hint',
		join_btn: 'groups_join_btn',
		leave_btn: 'groups_leave_btn',
		member_one: 'groups_member_one',
		member_many: 'groups_member_many',
		view_group: 'groups_view_group',
		explainer_title: 'groups_explainer_title',
		explainer_body: 'groups_explainer_body',
		loading: 'groups_loading',
		failed_to_load: 'groups_failed_to_load',
		could_not_update_join: 'groups_could_not_update_join',
		back_to_groups: 'groups_back_to_groups',
		posts_section: 'groups_posts_section',
		empty_timeline: 'groups_empty_timeline',
		post_by_mentioning: 'groups_post_by_mentioning',
		members_section: 'groups_members_section',
		post_placeholder: 'groups_post_placeholder',
		no_providers_hint: 'groups_no_providers_hint',
		loading_suggestions: 'groups_loading_suggestions',
		open_settings: 'groups_open_settings'
	},

	explore: {
		title: 'explore_title',
		sign_in: 'explore_sign_in',
		loading: 'explore_loading',
		empty: 'explore_empty',

		// What's Hot (/explore/hot)
		hot_title: 'explore_hot_title',
		hot_sub: 'explore_hot_sub',
		hot_loading: 'explore_hot_loading',
		hot_empty: 'explore_hot_empty',
		hot_source_server: 'explore_hot_source_server',
		hot_source_synth: 'explore_hot_source_synth',

		// Trending tags (/explore/tags)
		tags_title: 'explore_tags_title',
		tags_sub: 'explore_tags_sub',
		tags_loading: 'explore_tags_loading',
		tags_empty: 'explore_tags_empty',
		tags_select_hint: 'explore_tags_select_hint',
		tags_history_empty: 'explore_tags_history_empty',
		tags_uses: 'explore_tags_uses',
		tag_timeline_loading: 'explore_tag_timeline_loading',
		tag_timeline_empty: 'explore_tag_timeline_empty',

		// People + groups (/explore/suggestions)
		people_title: 'explore_people_title',
		people_sub: 'explore_people_sub',
		people_loading: 'explore_people_loading',
		people_empty: 'explore_people_empty',
		people_source_suggestions: 'explore_people_source_suggestions',
		people_source_directory: 'explore_people_source_directory',
		people_you_know: 'explore_people_you_know',
		groups_title: 'explore_groups_title',
		groups_sub: 'explore_groups_sub',
		groups_empty: 'explore_groups_empty',
		groups_open_settings: 'explore_groups_open_settings',

		// Trending links (/explore/links)
		links_title: 'explore_links_title',
		links_sub: 'explore_links_sub',
		links_loading: 'explore_links_loading',
		links_empty: 'explore_links_empty',
		links_source_server: 'explore_links_source_server',
		links_source_synth: 'explore_links_source_synth',
		links_shares: 'explore_links_shares',

		// Discover widgets (/explore)
		trending: 'explore_trending',
		see_all: 'explore_see_all',
		tile_discover: 'explore_tile_discover',
		tile_discover_sub: 'explore_tile_discover_sub',
		tile_verify: 'explore_tile_verify',
		tile_verify_sub: 'explore_tile_verify_sub',
		tile_move: 'explore_tile_move',
		tile_move_sub: 'explore_tile_move_sub',

		// Rate-limit bail-out (issue #49 user report), non-blocking notices.
		rate_limited: 'explore_rate_limited',
		rate_limited_empty: 'explore_rate_limited_empty'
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
	},

	admin: {
		title: 'admin_title',
		forbidden: 'admin_forbidden',
		forbidden_hint: 'admin_forbidden_hint',
		sign_in_hint: 'admin_sign_in_hint',
		sign_in: 'admin_sign_in',
		tab_accounts: 'admin_tab_accounts',
		tab_instance: 'admin_tab_instance',
		tab_features: 'admin_tab_features',
		accounts_search_placeholder: 'admin_accounts_search_placeholder',
		accounts_search_aria: 'admin_accounts_search_aria',
		accounts_search_btn: 'admin_accounts_search_btn',
		accounts_role: 'admin_accounts_role',
		accounts_locked: 'admin_accounts_locked',
		accounts_suspend: 'admin_accounts_suspend',
		accounts_unsuspend: 'admin_accounts_unsuspend',
		accounts_loading: 'admin_accounts_loading',
		accounts_empty: 'admin_accounts_empty',
		accounts_failed: 'admin_accounts_failed',
		instance_title: 'admin_instance_title',
		instance_registrations: 'admin_instance_registrations',
		instance_approval: 'admin_instance_approval',
		instance_save: 'admin_instance_save',
		instance_saved: 'admin_instance_saved',
		instance_failed: 'admin_instance_failed',
		instance_loading: 'admin_instance_loading',
		features_title: 'admin_features_title',
		features_hint: 'admin_features_hint',
		features_failed: 'admin_features_failed',
		locked_toggle: 'admin_locked_toggle',
		locked_hint: 'admin_locked_hint',
		insufficient_scope: 'admin_insufficient_scope',
		insufficient_scope_hint: 'admin_insufficient_scope_hint',
		relogin: 'admin_relogin'
	},

	events: {
		title: 'events_title',
		page_sub: 'events_page_sub',
		loading: 'events_loading',
		empty_title: 'events_empty_title',
		empty_sub: 'events_empty_sub',
		unsupported_title: 'events_unsupported_title',
		unsupported_sub: 'events_unsupported_sub',
		unsupported_hint: 'events_unsupported_hint'
	},

	nav: {
		profile_sign_in: 'nav_profile_sign_in',
		coming_soon: 'nav_coming_soon'
	}
} as const;

export type I18nKey = (typeof I18nTags)[keyof typeof I18nTags][keyof (typeof I18nTags)[keyof typeof I18nTags]];