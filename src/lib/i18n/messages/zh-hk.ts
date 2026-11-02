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
	common_write_your_warning_here: '敏感警告訊息',
	common_sign_in: '登入',
	common_retry: '重試',
	common_loading: '正在載入…',
	common_sign_in_to_view: '登入後即可查看此頁面。',
	common_error: '發生了一些問題。'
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
	statusCard_sensitive_media_alert: '隐藏內容 <br/> 點擊顯示',

	// Long-post clamp (#60).
	statusCard_expand_post: '顯示更多',
	statusCard_collapse_post: '收起',
	// Inline video player (#97).
	statusCard_video_play: '播放',
	statusCard_video_pause: '暫停',
	statusCard_video_mute: '靜音',
	statusCard_video_unmute: '取消靜音',
	statusCard_video_fullscreen: '全螢幕',
	statusCard_video_exit_fullscreen: '退出全螢幕',
	statusCard_video_seek: '進度',
	statusCard_video_volume: '音量'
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
	settings_columns_auto: '自動',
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
	notifications_filter_all: '全部',
	notifications_filter_mentions: '提及',
	notifications_filter_faved: '收藏',
	notifications_filter_boosted: '轉推',
	notifications_empty_mentions: '還沒有提及。',
	notifications_empty_mentions_hint: '有人提及你時，對應的文章會出現在這裡。',
	notifications_empty_faved: '還沒有收藏。',
	notifications_empty_faved_hint: '有人收藏你的文章時，它會出現在這裡。',
	notifications_empty_boosted: '還沒有轉推。',
	notifications_empty_boosted_hint: '有人轉推你的文章時，它會出現在這裡。',
};

// Shell navigation words added by the rewrite (issue #105).
const shellNavNew: Record<string, string> = {
	nav_admin: '管理',
};

// Groups: Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: '社群',
	groups_sign_in: '登入後即可瀏覽社群。',
	groups_discover_head: '群組 · 發掘',
	groups_find_a_group: '搵群組',
	groups_create_group: '建立群組',
	groups_create_group_hint: '此伺服器不支援建立群組。',
	groups_search_placeholder: '按社群帳號搜尋，例如 books@example.org',
	groups_search_aria: '要搜尋的社群帳號',
	groups_search_btn: '搜尋',
	groups_searching: '搜尋中…',
	groups_working: '處理中…',
	groups_not_found: '在 @{acct} 找不到社群。',
	groups_recommended_label: '推薦',
	groups_recommended_hint: '熱門社群伺服器：揀選一個即可搜尋。',
	groups_result_label: '結果',
	groups_join_btn: '加入',
	groups_leave_btn: '退出',
	groups_joined: '已加入',
	groups_public: '公開',
	groups_posts_count: '{count} 則帖子',
	groups_member_one: '{count} 位成員',
	groups_member_many: '{count} 位成員',
	groups_view_group: '檢視',
	groups_explainer_title: '社群如何運作',
	groups_explainer_body:
		'社群是 Fediverse 的群組帳號。加入社群即係關注佢；向社群發帖即係喺公開帖文中提及 @group@domain。社群冇擁有人。當有人提及一個新名字，新社群就會誕生。',
	groups_loading: '正在載入該社群…',
	groups_failed_to_load: '無法載入該社群。',
	groups_could_not_update_join: '無法更新加入狀態。',
	groups_back_to_groups: '返回社群',
	groups_posts_section: '帖子',
	groups_empty_timeline: '這個社群仲未有帖子。',
	groups_post_by_mentioning: '喺公開帖文中提及 @{acct} 即可在此發帖。',
	groups_members_section: '成員',
	groups_post_placeholder: '發帖到該社群…',
	groups_no_providers_hint: '在設定加入群組提供者後，呢度就會顯示推薦。',
	groups_loading_suggestions: '正在載入推薦…',
	groups_open_settings: '開啟設定',
	groups_no_matches: '冇群組符合「{term}」。',
	groups_loading_more: '載入緊更多…',
	groups_load_more_failed: '無法載入更多推薦。',
	groups_load_more_end: '你嘅提供方已經冇更多內容。',
	groups_menubar_more: '更多',
	groups_menubar_more_title: '發掘群組',
	groups_menubar_group_title: '群組：{name}',
	groups_search_community: '搜尋社群',
	groups_search_community_aria: '篩選該社群的帖子',
	groups_see_all: '睇晒全部',
	groups_show_less: '收起',
	groups_join_to_post: '加入該社群後即可發帖或留言',
	groups_lemmy_source: '而家顯示緊嚟自 {domain} 嘅最新帖子（唯讀）。',
	groups_lemmy_readonly_hint: '請登入該社群所在嘅站台後再互動',
	groups_lemmy_readonly_reason: '你仲未加入呢個群組，加入後即可發帖同互動',
	groups_load_more: '載入更多',
	groups_mine_title: '我的群組',
	groups_mine_head: '群組 · 我的群組',
	groups_mine_hint: '你參與過的所有群組。加入群組就係追蹤該群組演員，所以無論群組託管喺邊部伺服器，都會出現喺呢度。',
	groups_mine_loading: '載入緊你嘅群組…',
	groups_mine_filter_placeholder: '按名稱或者用戶名篩選',
	groups_mine_filter_aria: '按名稱或者用戶名篩選你嘅群組',
	groups_mine_empty: '你仲未參與過任何群組。',
	groups_mine_empty_hint:
		'群組就係你追蹤嘅帳號，所以無論佢喺呢部伺服器定係另一部，都會出現喺呢度。加入一個，佢就會留喺呢度，下次登入都仲喺度。',
	groups_mine_browse_suggested: '睇下推薦嘅群組',
	groups_suggested_head: '群組 · 推薦',
	groups_servers_title: '伺服器',
	groups_servers_head: '群組 · 伺服器',
	groups_server_title: '{domain} 上嘅群組',
	groups_server_empty: '你仲未參與過 {domain} 上嘅任何群組。',
	groups_menubar_mine: '我的群組',
	groups_menubar_mine_title: '你參與過嘅群組',
	groups_menubar_suggested: '推薦',
	groups_menubar_suggested_title: '搵同加入新嘅群組',
	groups_menubar_server_title: '你喺 {domain} 上嘅群組',
	groups_recheck: '重新檢查',
	groups_recheck_title: '問吓群組伺服器仲係咪群組',
	groups_recheck_running: '重新檢查緊…',
	groups_recheck_none: '冇嘢需要重新檢查。'
};

// Admin panel: English fallback until translated.
const admin: Record<string, string> = {
	admin_title: 'Admin panel',
	admin_forbidden: 'Access denied: admin only.',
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
	admin_instance_title: 'Instance settings',
	admin_instance_registrations: 'Allow registrations',
	admin_instance_approval: 'Require approval for new accounts',
	admin_instance_save: 'Save',
	admin_instance_saved: 'Instance settings saved.',
	admin_instance_failed: 'Failed to save instance settings.',
	admin_instance_loading: 'Loading instance…',
	admin_features_title: 'Feature toggles',
	admin_features_hint: 'Toggle instance features. Changes are applied via the admin API.',
	admin_features_failed: 'Failed to update feature toggle.',
	admin_locked_toggle: 'Lock account (require approval for new followers)',
	admin_locked_hint: 'When locked, follow requests need your approval.'
};

// Explore / What's Hot (issue #49).
const explore: Record<string, string> = {
	explore_title: '探索',
	explore_sign_in: '登入後即可探索聯邦宇宙。',
	explore_loading: '正在載入探索內容…',
	explore_empty: '呢度暫時冇內容。',
	explore_hot_title: '熱門',
	explore_hot_sub:
		'喺你嘅裝置上為熱門帖文排名：綜合互動、討論、時效，並做多樣性處理，避免同樣嘅聲音霸榜。',
	explore_hot_loading: '正在搵緊熱門內容…',
	explore_hot_empty: '暫時冇熱門帖文。',
	explore_hot_source_server: '根據本伺服器嘅熱門帖文排名。',
	explore_hot_source_synth: '本伺服器冇熱門帖文 API，已由公開時間線合成熱門內容。',
	explore_tags_title: '熱門標籤',
	explore_tags_sub: '大家正在討論嘅話題，含最近 7 日嘅使用量。',
	explore_tags_loading: '正在載入熱門標籤…',
	explore_tags_empty: '本伺服器冇熱門標籤。',
	explore_tags_select_hint: '揀一個標籤睇佢嘅時間線。',
	explore_tags_history_empty: '暫時冇歷史資料',
	explore_tags_uses: '{count} 次使用 | {count} 次使用',
	explore_tag_timeline_loading: '正在載入標籤時間線…',
	explore_tag_timeline_empty: '暫時冇帶呢個標籤嘅帖文。',
	explore_people_title: '人物',
	explore_people_sub: '你可能想追蹤嘅帳號。',
	explore_people_loading: '正在載入推薦人物…',
	explore_people_empty: '暫時冇推薦。',
	explore_people_source_suggestions: '來自本伺服器嘅推薦。',
	explore_people_source_directory: '呢度攞唔到推薦，改為顯示個人檔案目錄。',
	explore_people_you_might_know: '你可能識嘅 {count} 個人 | 你可能識嘅 {count} 個人',
	explore_people_server_title: '伺服器推薦',
	explore_groups_title: '推薦群組',
	explore_groups_sub: '嚟自你嘅提供方嘅群組，一齊參與討論。',
	explore_groups_empty: '暫時冇群組推薦。請喺設定加入群組提供方。',
	explore_groups_open_settings: '開啟設定',
	explore_links_title: '熱門連結',
	explore_links_sub: '聯邦宇宙入面正被分享嘅內容。',
	explore_links_loading: '正在載入熱門連結…',
	explore_links_empty: '暫時冇熱門連結。',
	explore_links_source_server: '來自本伺服器嘅熱門連結。',
	explore_links_source_synth: '本伺服器冇熱門連結 API，已由公開帖文彙總。',
	explore_links_shares: '{count} 次分享 | {count} 次分享',
	explore_trending: '趨勢',
	explore_see_all: '睇晒全部',
	explore_tile_discover: '探索聯邦宇宙',
	explore_tile_discover_sub: '睇吓大家正喺度討論緊乜。',
	explore_tile_verify: '驗證你嘅身分',
	explore_tile_verify_sub: '加入資料欄位，等人知係你本人。',
	explore_tile_move: '搬走而唔失去追蹤者',
	explore_tile_move_sub: '將舊帳號重新導向到呢度，保住你嘅追蹤者。',
	explore_rate_limited: '伺服器正在限制請求頻率。先顯示已有嘅內容，稍後會自動重試。',
	explore_rate_limited_empty: '伺服器正在限制請求頻率。暫時冇嘢可以顯示，請一分鐘後再試。'
};

/**
 * Page descriptions and empty-state copy (issue #105). English for now: the
 * shape is what a translation pass needs.
 */
/**
 * Page descriptions and empty-state copy (issue #105). English for now: the
 * shape is what a translation pass needs.
 */
const pageCopy: Record<string, string> = {
	// Page descriptions (issue #105): one line per route, sentence case.
	page_local_sub: 'Posts from people on this server.',
	page_public_sub: 'Posts from every instance this server knows about.',
	page_notifications_sub: 'Mentions, boosts, favourites and new followers.',
	page_groups_sub: 'The groups you have joined, wherever they are hosted.',
	page_groups_servers_sub: 'Every server you have a group on.',
	page_groups_server_sub: 'The groups you have joined on {domain}.',
	page_gatherings_sub: 'Private conversations and video calls with people you follow.',
	page_events_your_events_sub: 'Events you saved with ★ Interested, kept in this browser.',
	page_events_groups_sub: 'Public events from the event servers you added in settings.',
	page_events_past_sub: 'Events that have already ended.',
	page_lists_manage_sub: 'Rename this list and choose who is in it.',
	page_lists_timeline_sub: 'Posts from the people in this list.',
	page_admin_sub: 'Manage accounts, instance settings and features.',

	// Empty-state titles and descriptions (issue #105).
	page_empty_no_saved_events_title: 'No saved events.',
	page_empty_no_group_events_title: 'No group events.',
	page_empty_no_past_events_title: 'No past events.',
	page_empty_no_members_title: 'No members yet.',
	page_empty_add_member_hint: 'Search for a handle above to add someone.',
	page_empty_no_places_title: 'No places yet.',
	page_empty_no_posts_title: 'No posts yet.',
	page_empty_no_reviews_title: 'No reviews yet.',
	page_empty_server_hint: 'Join a group and its server appears here.',
	page_empty_group_server_hint: 'Join a group on this server and it appears here.',
	page_empty_notifications_hint: 'New activity on your posts and profile shows up here.',
	page_empty_nothing_hot_title: 'Nothing hot yet.',
	page_empty_no_tags_title: 'No trending tags.',
	page_empty_no_links_title: 'No trending links.',
	page_empty_no_people_title: 'No people to suggest.',
	page_empty_no_group_suggestions_title: 'No group suggestions.',
	page_empty_no_tag_posts_title: 'Nothing tagged yet.',
	page_empty_conversations_hint:
		'Send a private message to someone you follow to start one.',
	page_empty_account_posts_hint: 'Posts this account shares appear here.',
	page_empty_people_hint: 'Accounts appear here once this profile follows or is followed by someone.',
	page_empty_photos_hint: 'Photos this account shared appear here.',
	page_empty_videos_hint: 'Videos this account shared appear here.',
	page_empty_accounts_hint: 'Try a different search term.',
	page_empty_no_videos_title: 'No videos yet.',
	page_empty_no_people_here_title: 'No people yet.',
	page_empty_place_photos_hint: 'Photos from posts about this place appear here.'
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
	...admin,
	...explore,
	...pageCopy,
	...shellNavNew
};