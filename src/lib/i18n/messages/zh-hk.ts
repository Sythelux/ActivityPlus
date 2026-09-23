/**
 * Traditional Chinese (Hong Kong) message catalog, ported 1:1 from
 * `src.bak/i18n/zh-hk.ts`. Missing keys (lists/profile/new UI strings)
 * fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
	oauth_login_hint: '授權登錄',
	oauth_server_input_label: 'Mastodon 連結',
	oauth_please_input_server_url: '請輸入 Mastodon 連結',
	oauth_please_input_correct_server_url: '請輸入準確的 Mastodon 連結',
	oauth_register_app_error_message: '請檢查目標連結是否準確',
	oauth_confirm_input: '確認'
};

const common: Record<string, string> = {
	common_status_visibility_public: '公共',
	common_status_visibility_unlisted: '公開',
	common_status_visibility_private: '關注者',
	common_status_visibility_direct: '私人訊息',
	common_status_visibility_public_desc: '在公共時間軸顯示',
	common_status_visibility_unlisted_desc: '公開，但不在公共時間軸顯示',
	common_status_visibility_private_desc: '只有關注你用戶能看到',
	common_status_visibility_direct_desc: '只有提及的用戶能看到',
	common_drag_and_drop_to_upload: '將檔案拖放至此上載',
	common_write_your_warning_here: '敏感警告訊息'
};

const statusCard: Record<string, string> = {
	statusCard_post_new_status_placeholder: '你有什麼新動態？',
	statusCard_reply_to_main_status: '新增留言…',
	statusCard_reply_to_replier: '回覆',
	statusCard_cancel_post: '取消',
	statusCard_submit_post: '發佈',
	statusCard_show_content: '顯示內容',
	statusCard_hide_content: '隱藏內容',
	statusCard_mute_status: '忽略',
	statusCard_delete_status: '刪除',
	statusCard_delete_status_confirm: '你確定要刪除這則訊息嗎？',
	statusCard_do_delete_status_btn: '刪除',
	statusCard_cancel_delete_status_btn: '取消',
	statusCard_originally_shared_by: '最初由{displayName}<span class="at-name">@{atName}</span>分享',
	statusCard_sensitive_media_alert: '隐藏內容 <br/> 點擊顯示'
};

const drawer: Record<string, string> = {
	drawer_home: '主頁',
	drawer_public: '跨站時間軸',
	drawer_tag: '標籤',
	drawer_local: '本站時間軸',
	drawer_profile: '個人檔案',
	drawer_settings: '設定',
	drawer_logout: '登出',
	drawer_do_logout_message_confirm: '確定登出？',
	drawer_do_logout_message_yes: '是',
	drawer_do_logout_message_no: '否',
	drawer_to_host_instance: '前往當前實例站點',
	drawer_search_input_placeholder: '搜索',
	drawer_search_result_people_label: '用戶',
	drawer_search_result_hashtag_label: '話題標籤'
};

const settings: Record<string, string> = {
	settings_general_label: '一般',
	settings_choose_theme: '選擇主題：',
	settings_choose_language: '選擇語言：',
	settings_use_multi_line_mode: '使用多列佈局模式：',
	settings_maximum_number_of_columns_in_multi_line_mode: '多列佈局模式下的最大列數：',
	settings_show_sensitive_media_files: '總是顯示被標記為敏感的媒體文件：',
	settings_auto_expand_spoiler_text: '總是顯示被警告折疊的文本內容：',
	settings_auto_load_new_status: '總是自動加載最新嘟文：',
	settings_post_privacy: '文章預設為：',
	settings_post_media_as_sensitive: '預設我的內容為敏感內容：',
	settings_only_mention_target_user: '回覆時僅提及目標使用者',
	settings_stream_label: '訊息串',
	settings_media_label: '媒體內容',
	settings_personality_label: '個人化',
	settings_publishing_label: '發佈',
	settings_web_label: '站内',
	settings_changes_successfully_saved: '已成功儲存修改'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: '你已看完了所有訊息',
	timeLines_new_message_notice: '{count}條新訊息',
	timeLines_whats_new_with_you: '你有什麼新動態？'
};

const postStatusDialog: Record<string, string> = {
	post_status_dialog_do_discard_message_confirm: '確定要捨棄這則訊息嗎？',
	post_status_dialog_do_keep_message: '保留',
	post_status_dialog_do_discard_message: '捨棄',
	post_status_dialog_text_character_limit_exceed: '內容超出500個字符的限制了'
};

const notifications: Record<string, string> = {
	notifications_someone_followed_you: '關注了你',
	notifications_mentioned_you: '提及了你',
	notifications_favourited_your_status: '收藏了你的文章',
	notifications_boosted_your_status: '轉推你的文章'
};

// The classic verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: '轉推你的文章',
	notifications_plussed_your_status: '收藏了你的文章',
};

// Groups, Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: '社群',
	groups_sign_in: '登入後即可瀏覽社群。',
	groups_discover: '發掘群組',
	groups_page_sub: '加入 Fediverse 群組社群，跟進他們的討論。',
	groups_search_placeholder: '按社群帳號搜尋，例如 books@example.org',
	groups_search_aria: '要搜尋的社群帳號',
	groups_search_btn: '搜尋',
	groups_searching: '搜尋中…',
	groups_not_found: '在 @{acct} 找不到社群。',
	groups_recommended_label: '推薦',
	groups_recommended_hint: '熱門社群伺服器, 揀選一個即可搜尋。',
	groups_join_btn: '加入',
	groups_leave_btn: '退出',
	groups_member_one: '{count} 位成員',
	groups_member_many: '{count} 位成員',
	groups_view_group: '開啟社群',
	groups_explainer_title: '社群如何運作',
	groups_explainer_body:
		'社群是 Fediverse 的群組帳號。加入社群即係關注佢；向社群發帖即係喺公開帖文中提及 @group@domain。社群冇擁有人, 當有人提及一個新名字，新社群就會誕生。',
	groups_loading: '正在載入該社群…',
	groups_failed_to_load: '無法載入該社群。',
	groups_could_not_update_join: '無法更新加入狀態。',
	groups_back_to_groups: '返回社群',
	groups_posts_section: '帖子',
	groups_empty_timeline: '這個社群仲未有帖子。',
	groups_post_by_mentioning: '喺公開帖文中提及 @{acct} 即可在此發帖。',
	groups_members_section: '成員',
	groups_post_placeholder: '發帖到該社群…'
};

// Admin panel, English fallback until translated.
const admin: Record<string, string> = {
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
	admin_locked_hint: 'When locked, follow requests need your approval.'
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
	...notificationsNew,
	...communities,
	...admin
};