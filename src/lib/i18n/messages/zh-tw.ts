/**
 * Traditional Chinese (Taiwan) message catalog, ported 1:1 from
 * `src.bak/i18n/zh-tw.ts`. Missing keys (lists/profile/new UI strings)
 * fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
	oauth_login_hint: '授權登入',
	oauth_server_input_label: 'Mastodon 連結',
	oauth_please_input_server_url: '請輸入 Mastodon 連結',
	oauth_please_input_correct_server_url: '請輸入準確的 Mastodon 連結',
	oauth_register_app_error_message: '請檢查目標連結是否準確',
	oauth_confirm_input: '確認'
};

const common: Record<string, string> = {
	common_status_visibility_public: '公開貼',
	common_status_visibility_unlisted: '不列出來',
	common_status_visibility_private: '關注貼',
	common_status_visibility_direct: '直接貼',
	common_status_visibility_public_desc: '貼到公開時間軸',
	common_status_visibility_unlisted_desc: '不要貼到公開時間軸',
	common_status_visibility_private_desc: '只貼給關注者',
	common_status_visibility_direct_desc: '只貼給提到的使用者',
	common_drag_and_drop_to_upload: '將檔案拖放至此上載',
	common_write_your_warning_here: '敏感警告訊息',
	common_sign_in: '登入',
	common_retry: '重試',
	common_loading: '正在載入…',
	common_sign_in_to_view: '登入後即可檢視此頁面。',
	common_error: '發生了一些問題。'
};

const statusCard: Record<string, string> = {
	// Boosters as a facepile (#101): label only, the faces carry the names.
	statusCard_boosted_by_prefix: '轉推者：',
	statusCard_post_new_status_placeholder: '最近有什麼新鮮事？',
	statusCard_reply_to_main_status: '發表留言...',
	statusCard_reply_to_replier: '回覆',
	statusCard_cancel_post: '取消',
	statusCard_submit_post: '發佈',
	statusCard_show_content: '顯示內容',
	statusCard_hide_content: '隱藏內容',
	statusCard_mute_status: '忽略',
	statusCard_delete_status: '刪除',
	statusCard_delete_status_confirm: '確定要刪除這則訊息嗎？',
	statusCard_do_delete_status_btn: '删除',
	statusCard_cancel_delete_status_btn: '取消',
	statusCard_originally_shared_by: '{displayName}<span class="at-name">@{atName}</span>最先分享這則訊息',
	statusCard_sensitive_media_alert: '隐藏內容 <br/> 點來看',

	// Long-post clamp (#60).
	statusCard_expand_post: '顯示更多',
	statusCard_collapse_post: '收起',
	// Inline video player (#97).
	statusCard_video_play: '播放',
	statusCard_video_pause: '暫停',
	statusCard_video_mute: '靜音',
	statusCard_video_unmute: '取消靜音',
	statusCard_video_fullscreen: '全螢幕',
	statusCard_video_exit_fullscreen: '結束全螢幕',
	statusCard_video_seek: '進度',
	statusCard_video_volume: '音量'
};

const drawer: Record<string, string> = {
	drawer_home: '首頁',
	drawer_public: '聯盟時間軸',
	drawer_local: '本地時間軸',
	drawer_tag: '主題標籤',
	drawer_profile: '個人資料',
	drawer_settings: '設定',
	drawer_logout: '登出',
	drawer_do_logout_message_confirm: '確定登出？',
	drawer_do_logout_message_yes: '是',
	drawer_do_logout_message_no: '否',
	drawer_to_host_instance: '前往當前實例站點',
	drawer_search_input_placeholder: '搜索',
	drawer_search_placeholder: '搜尋 Fediverse',
	drawer_search_result_people_label: '用戶',
	drawer_search_result_hashtag_label: '話題標籤'
};

const settings: Record<string, string> = {
	settings_columns_auto: '自動',
	settings_muted_sub:
		'從嘟文選單封鎖的嘟文會在你的伺服器上封鎖；你封鎖的使用者保存在此瀏覽器中。兩個清單都只顯示在此瀏覽器中封鎖的內容, , 你的伺服器不會公布完整清單。',
	settings_no_muted_posts:
		'還沒有在此應用程式中封鎖的嘟文。用嘟文的選單封鎖後，它會出現在這裡。',
	settings_muted_posts_partial:
		'這裡只列出你在此瀏覽器中封鎖的嘟文。你的伺服器不會公布其他被封鎖的嘟文，所以它們仍被封鎖，但無法在這裡顯示。',
	settings_unmute_failed: '無法取消封鎖。請檢查網路連線後再試一次。',
	settings_muted_summary_posts: '{count} 則在此封鎖的嘟文',
	settings_general_label: '一般',
	settings_choose_theme: '選擇主題：',
	settings_theme_label: '主題',
	settings_theme_light: '淺色',
	settings_theme_dark: '深色',
	settings_theme_system: '跟隨系統',
	settings_search_kw_theme: '主題, 顏色, 深色, 淺色, 外觀',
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
	settings_changes_successfully_saved: '已成功儲存修改',

	// Settings > About: how the app was made.
	settings_about_made_title: '這是如何製作的',
	settings_about_made_body:
		'Activity+ 主要是由 AI 撰寫的，由人類統籌。負責指揮的人並不具備獨自撰寫它的技能。這就是它的製作方式，粗糙之處之所以在那裡，也是因為這個。',

	// Issue #128: the strip's magnifier opens the cross-category search.
	settings_search_placeholder: '搜尋設定',
	settings_search_aria: '搜尋設定',
	settings_search_clear: '清除搜尋',
	settings_search_close: '關閉搜尋',
	settings_search_no_matches: '沒有與「{query}」相符的設定。',
	settings_search_count: '顯示 1 項設定 | 顯示 {count} 項設定'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: '你已看完了所有訊息',
	timeLines_new_message_notice: '{count}條新訊息',
	timeLines_whats_new_with_you: '最近有什麼新鮮事？'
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
	// 全部清除及 Firefish 的替代說法（#169）。
	notifications_clear_all: '全部清除',
	notifications_clear_all_confirm: '清除所有通知？此操作無法復原，追蹤通知也會一併被刪除。',
	notifications_clear_all_done: '已清除所有通知。',
	notifications_clear_all_failed: '無法清除你的通知。沒有刪除任何內容。',
	notifications_mark_all_read: '全部標為已讀',
	notifications_mark_all_read_confirm: '把所有通知標為已讀？',
	notifications_mark_all_read_done: '已把所有通知標為已讀。',
	notifications_mark_all_read_failed: '無法把通知標為已讀。'
};

// Shell navigation words added by the rewrite (issue #105).
const shellNavNew: Record<string, string> = {
	nav_admin: '管理',
	// Issue #128: one Menubar tab on a status page.
	statuses_thread: '討論串'
};

// Groups: Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: '社群',
	groups_sign_in: '登入後即可瀏覽社群。',
	groups_discover_head: '群組 · 發掘',
	groups_find_a_group: '尋找群組',
	groups_create_group: '建立群組',
	groups_create_group_hint: '此伺服器不支援建立群組。',
	groups_search_placeholder: '依社群帳號搜尋，例如 books@example.org',
	groups_search_aria: '要搜尋的社群帳號',
	groups_search_btn: '搜尋',
	groups_searching: '搜尋中…',
	groups_working: '處理中…',
	groups_not_found: '在 @{acct} 找不到社群。',
	groups_recommended_label: '推薦',
	groups_recommended_hint: '熱門社群伺服器：選一個即可搜尋。',
	groups_result_label: '結果',
	groups_join_btn: '加入',
	groups_leave_btn: '退出',
	groups_joined: '已加入',
	groups_public: '公開',
	groups_posts_count: '{count} 則貼文',
	groups_member_one: '{count} 位成員',
	groups_member_many: '{count} 位成員',
	groups_view_group: '檢視',
	groups_explainer_title: '社群如何運作',
	groups_explainer_body:
		'社群是 Fediverse 的群組帳號。加入社群就是關注它；向社群發文就是在公開貼文中提及 @group@domain。社群沒有擁有者。當有人提及一個新名字，新的社群就誕生了。',
	groups_loading: '正在載入該社群…',
	groups_failed_to_load: '無法載入該社群。',
	groups_could_not_update_join: '無法更新加入狀態。',
	groups_back_to_groups: '返回社群',
	groups_posts_section: '貼文',
	groups_empty_timeline: '這個社群還沒有貼文。',
	groups_post_by_mentioning: '在公開貼文中提及 @{acct} 即可在此發文。',
	groups_members_section: '成員',
	groups_post_placeholder: '發文到該社群…',
	groups_no_providers_hint: '在設定中加入群組提供者後，這裡就會顯示推薦。',
	groups_loading_suggestions: '正在載入推薦…',
	groups_open_settings: '開啟設定',
	groups_no_matches: '沒有符合「{term}」的群組。',
	groups_loading_more: '正在載入更多…',
	groups_load_more_failed: '無法載入更多推薦。',
	groups_load_more_end: '你的提供者已經沒有更多內容。',
	groups_menubar_more: '更多',
	groups_menubar_more_title: '發掘群組',
	groups_menubar_group_title: '群組：{name}',
	groups_search_community: '搜尋社群',
	groups_search_community_aria: '篩選該社群的貼文',
	groups_see_all: '查看全部',
	groups_show_less: '收起',
	groups_join_to_post: '加入該社群後即可發文或留言',
	groups_lemmy_source: '正在顯示來自 {domain} 的最新貼文（唯讀）。',
	groups_lemmy_readonly_hint: '請登入該社群所在的站台後再互動',
	groups_lemmy_readonly_reason: '你還沒有加入這個群組，加入後即可發文和互動',
	groups_load_more: '載入更多',
	groups_mine_title: '我的群組',
	groups_mine_head: '群組 · 我的群組',
	groups_mine_hint: '你加入的所有群組。加入群組就是追蹤該群組演員，所以無論群組託管在哪台伺服器上，都會出現在這裡。',
	groups_mine_loading: '正在載入你的群組…',
	groups_mine_empty: '你還沒有加入任何群組。',
	groups_mine_empty_hint:
		'群組就是你追蹤的帳號，所以無論它在這台伺服器上還是別的伺服器上，都會出現在這裡。加入一個，它就會留在這裡，下次登入也還在。',
	groups_mine_browse_suggested: '瀏覽推薦的群組',
	groups_suggested_head: '群組 · 推薦',
	groups_servers_title: '伺服器',
	groups_servers_head: '群組 · 伺服器',
	groups_server_title: '{domain} 上的群組',
	groups_server_empty: '你還沒有加入 {domain} 上的任何群組。',
	groups_menubar_mine: '我的群組',
	groups_menubar_mine_title: '你加入的群組',
	groups_menubar_suggested: '推薦',
	groups_menubar_suggested_title: '尋找並加入新的群組',
	groups_menubar_server_title: '你在 {domain} 上的群組',
	groups_recheck: '重新檢查',
	groups_recheck_title: '向群組伺服器確認這是否仍是群組',
	groups_recheck_running: '正在重新檢查…',
	groups_recheck_none: '沒有需要重新檢查的內容。'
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
	explore_empty: '這裡暫時沒有內容。',
	explore_hot_title: '熱門',
	explore_hot_sub:
		'在你的裝置上為熱門貼文排名：綜合互動、討論、時效，並做多樣性處理，避免同樣的聲音霸榜。',
	explore_hot_loading: '正在尋找熱門內容…',
	explore_hot_empty: '暫時沒有熱門貼文。',
	explore_hot_source_server: '根據本伺服器的熱門貼文排名。',
	explore_hot_source_synth: '本伺服器沒有熱門貼文 API，已從公開時間線合成熱門內容。',
	explore_tags_title: '熱門標籤',
	explore_tags_sub: '大家正在討論的話題，含最近 7 天的使用量。',
	explore_tags_loading: '正在載入熱門標籤…',
	explore_tags_empty: '本伺服器沒有熱門標籤。',
	explore_tags_select_hint: '選擇一個標籤查看它的時間線。',
	explore_tags_history_empty: '尚無歷史資料',
	explore_tags_uses: '最近 7 天 {count} 次使用 | 最近 7 天 {count} 次使用',
	explore_tags_uses_compact: '{count} 次 · 7 天 | {count} 次 · 7 天',
	explore_tag_timeline_loading: '正在載入標籤時間線…',
	explore_tag_timeline_empty: '尚無帶此標籤的貼文。',
	explore_people_title: '人物',
	explore_people_sub: '你可能想追蹤的帳號。',
	explore_people_loading: '正在載入推薦人物…',
	explore_people_empty: '暫時沒有推薦。',
	explore_people_source_suggestions: '來自本伺服器的推薦。',
	explore_people_source_directory: '此處無法取得推薦，改為顯示個人檔案目錄。',
	explore_people_you_might_know: '你可能認識的 {count} 個人 | 你可能認識的 {count} 個人',
	explore_people_server_title: '伺服器推薦',
	explore_groups_title: '推薦群組',
	explore_groups_sub: '來自你的提供方的群組，一起參與討論。',
	explore_groups_empty: '尚無群組推薦。請在設定中新增群組提供方。',
	explore_groups_open_settings: '開啟設定',
	explore_links_title: '熱門連結',
	explore_links_sub: '聯邦宇宙中正在被分享的內容。',
	explore_links_loading: '正在載入熱門連結…',
	explore_links_empty: '暫時沒有熱門連結。',
	explore_links_source_server: '來自本伺服器的熱門連結。',
	explore_links_source_synth: '本伺服器沒有熱門連結 API，已從公開貼文中彙總。',
	explore_links_shares: '{count} 次分享 | {count} 次分享',
	explore_end_of_list: '已經到達此清單的結尾。',
	explore_trending: '趨勢',
	explore_see_all: '檢視全部',
	explore_tile_discover: '探索聯邦宇宙',
	explore_tile_discover_sub: '看看大家正在討論什麼。',
	explore_tile_verify: '驗證你的身分',
	explore_tile_verify_sub: '新增資料欄位，讓別人確認是你本人。',
	explore_tile_move: '搬移而不失去追蹤者',
	explore_tile_move_sub: '把舊帳號重新導向到這裡，保住你的追蹤者。',
	explore_rate_limited: '伺服器正在限制請求頻率。先顯示已有的內容，稍後會自動重試。',
	explore_rate_limited_empty: '伺服器正在限制請求頻率。暫時沒有內容，請一分鐘後重試。'
};

const searchI18nZhTw: Record<string, string> = {
	search_kind_person: "使用者",
	search_kind_post: "貼文",
	search_kind_tag: "主題標籤",
	search_kind_event: "活動",
	search_kind_place: "地點",
	search_kind_group: "群組",
	search_hint_empty: "輸入至少兩個字元即可搜尋使用者、貼文和主題標籤。",
	search_searching: "正在搜尋…",
	search_no_results: "找不到結果，換個詞或使用 Mastodon 運算子試試。",
	search_failed: "搜尋失敗，請檢查網路後再試一次。",
	search_truncated: "結果太多，這裡放不下。按 Enter 開啟完整搜尋。",
	search_truncated_kind: "{kind}的結果太多，這裡放不下。按 Enter 開啟完整搜尋。",
	search_clear: "清除搜尋",
	search_close: "關閉搜尋",
	search_result_count: "1 個結果 | {count} 個結果",
	search_panel_label: "搜尋結果",
	search_op_has: "has",
	search_op_has_desc: "只保留包含某種附件的貼文。",
	search_op_is: "is",
	search_op_is_desc: "只保留標記敏感、回覆或引用他人的貼文。",
	search_op_from: "from",
	search_op_from_desc: "只看某人的貼文，自己的用 from:me。",
	search_op_language: "language",
	search_op_language_desc: "只保留一種語言的貼文，用兩位語言代碼。",
	search_op_before: "before",
	search_op_before_desc: "只保留早於該日期的貼文。",
	search_op_after: "after",
	search_op_after_desc: "只保留晚於該日期的貼文。",
	search_op_during: "during",
	search_op_during_desc: "只保留某一天、某個月或某一年的貼文。",
	search_op_in: "in",
	search_op_in_desc: "選擇索引：全部、只限自己的互動、公開索引。",
	search_group_content: "貼文內容",
	search_group_author: "作者和語言",
	search_group_time: "時間",
	search_group_scope: "搜尋範圍",
	search_sigil_person: "使用者",
	search_sigil_person_desc: "只看使用者，絕不作為文字送給伺服器。",
	search_sigil_post: "貼文",
	search_sigil_post_desc: "只看貼文。",
	search_sigil_tag: "主題標籤",
	search_sigil_tag_desc: "只看主題標籤。",
	search_sigil_event: "活動",
	search_sigil_event_desc: "用名字搜尋活動，只輸入標記就瀏覽最近的活動。",
	search_sigil_place: "地點",
	search_sigil_place_desc: "用名字搜尋地點；因為地圖服務禁止逐鍵請求，需要按 Enter。",
	search_sigil_group: "群組",
	search_sigil_group_desc: "解析群組帳號，或篩選已設定的群組目錄。",
	search_fix_operator_only: "請加一個關鍵詞，只有運算子時沒有可搜尋的內容。",
	search_fix_invalid_date: "這個日期讀不出來，請用 2026、2026-01 或 2026-01-31。",
	search_fix_unknown_prefix: "伺服器不認識這個前綴，因此當作普通詞搜尋。",
	search_fix_invalid_language: "語言代碼類似 de 或 en-US，這一個將當作普通詞搜尋。",
	search_fix_unknown_value: "伺服器不支援該值，請從清單中選擇。",
	search_fix_unknown_sigil: "這不是搜尋類型，將當作普通詞搜尋。",
	search_sheet_title: "搜尋運算子",
	search_rail_title: "運算子",
	search_rail_open: "顯示運算子",
	search_rail_fix: "請先修正查詢",
	search_values_title: "下一個值",
	search_recent_title: "最近的搜尋",
	search_recent_clear: "清除",
	search_reason_unsupported: "該伺服器無法搜尋這個。",
	search_reason_no_full_text: "該伺服器關閉了貼文搜尋，仍可搜尋使用者和主題標籤。",
	search_reason_no_status_search: "這種伺服器不搜尋貼文。",
	search_reason_no_event_provider: "在設定中新增活動伺服器後即可搜尋活動。",
	search_reason_no_maps_provider: "在設定中新增地點搜尋服務後即可搜尋地點。",
	search_reason_no_group_providers: "在設定中新增群組伺服器或帳號後即可搜尋群組。",
	search_reason_prefix_not_parsed: "這台伺服器無法解析 {prefix}，因此不會送出查詢。",
	search_note_gts_own_posts: "該伺服器只搜尋自己的貼文和對你的回覆。",
	search_note_not_a_group: "該帳號是個人帳號，不是群組。",
	search_note_group_unresolved: "無法把該帳號解析為群組。",
	search_note_group_directory: "群組沒有文字搜尋，因此篩選了已設定的目錄。",
	search_note_group_enter: "群組目錄在按 Enter 後篩選。",
	search_note_event_enter: "按 Enter 後才會搜尋活動。",
	search_page_title: "搜尋",
	search_page_results_for: "「{query}」的結果",
	search_kind_all: "全部",
	search_scope_label: "把結果限定為一種",
	search_sign_in: "搜尋需要在這台伺服器登入的帳號。登入後才能搜尋使用者、貼文和話題標籤。",
	search_reason_sign_in: "登入後才能搜尋。",
	search_pager_label: "結果分頁",
	search_page_previous: "上一頁",
	search_page_next: "下一頁",
	search_page_number: "第 {page} 頁",
	search_help: "說明",
	search_operators_title: "搜尋運算子",
	search_operators_sub: "這個輸入框能理解的查詢語言，以及該伺服器能回答什麼。",
	search_note_event_listing: "有活動伺服器沒有搜尋，因此篩選了它最近的活動。",
	search_note_pleroma_public: "該伺服器只搜尋公開貼文。",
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

// Issue #147: the area filter (Menubar magnifier, its row, and the Places
// empty result).
const areaFilterZhTw: Record<string, string> = {
	filter_label: '篩選此頁面',
	filter_clear: '清除篩選',
	filter_close: '關閉篩選',
	places_no_matches: '沒有符合「{term}」的地點。',
};

// Catch up (issue #173): the bounded view of a feed.
const catchUpNew: Record<string, string> = {
	catchUp_action: '追趕',
	catchUp_action_title: '把此動態最近一小時顯示為有終點的合集',
	catchUp_scope_title: '追趕{feed}',
	catchUp_feed_home: '關注中',
	catchUp_posts: '{count}則帖文',
	catchUp_people: '{count}人',
	catchUp_summary: '來自{people}的{posts}，{from}至{to}。',
	catchUp_empty: '此時段內沒有新帖文。',
	catchUp_partial: '只讀取了時段的一部分，顯示已找到的內容。',
	catchUp_done: '完成',
	catchUp_end: '已經到底了。',
	catchUp_loading: '正在回溯你的動態…',
	catchUp_failed: '無法讀取你的動態。',
	catchUp_feed_local: '本站',
	catchUp_feed_public: '公開',
	catchUp_window_label: '回溯多久',
	catchUp_window_option_title: '最近 {count} 小時的貼文 | 最近 {count} 小時的貼文',
	catchUp_caught_up: '已全部看完!',
	catchUp_covers_complete: '涵蓋 {from} 至 {to}。',
	catchUp_covers_partial: '我們只看到 {from} 之後的內容,更早的貼文可能缺失。',
	catchUp_covers_unknown: '無法讀取你的動態,因此不確定你錯過了什麼。',
	catchUp_unreadable: '無法查看'
};

/** Catch-up window setting (issue #183). */
const catchUpSettings: Record<string, string> = {
	settings_group_catch_up: '補看',
	settings_catch_up_middle: '補看時間窗口',
	settings_catch_up_middle_hint: '補看時間窗口的中間檔位，介於固定的 1 小時和 12 小時之間。',
	settings_catch_up_hours_option: '{n} 小時',
	settings_search_kw_catch_up: '補看, 時間窗口, 小時, 時間軸, 錯過',
	settings_catch_up_across: '「你的所有清單」卡片',
	settings_catch_up_across_hint: '清單補看中的一張卡片，指向清單之外等待閱讀的貼文。關閉後此帳號不再顯示。',
	settings_catch_up_across_restore: '重新顯示',
	settings_catch_up_across_shown: '卡片正在顯示。',
	settings_search_kw_catch_up_tile: '所有清單, 卡片, 已關閉, 還原, 重新顯示'
};

const catchUpViewNew: Record<string, string> = {
	catchUp_controls_label: '篩選、排序和分組',
	catchUp_facets_label: '顯示',
	catchUp_facet_all: '全部',
	catchUp_facet_original: '原創',
	catchUp_facet_reply: '回覆',
	catchUp_facet_boost: '轉發',
	catchUp_facet_empty: '此篩選中沒有內容。',
	catchUp_sort_label: '排序',
	catchUp_sort_date: '日期',
	catchUp_sort_replies: '回覆',
	catchUp_sort_likes: '讚',
	catchUp_sort_boosts: '轉發',
	catchUp_sort_density: '熱度',
	catchUp_sort_asc: '升序',
	catchUp_sort_desc: '降序',
	catchUp_group_label: '分組',
	catchUp_group_none: '無',
	catchUp_group_authors: '作者',
	catchUp_reset: '重設',
	catchUp_reset_title: '還原為最新優先、不分組',
	catchUp_order_changed: '目前檢視不是按日期排序。',
	catchUp_list_title: '此清單',
	catchUp_list_summary: '{name} · {people} · {posts}',
	catchUp_people_label: '此清單中的人，依貼文數由多到少',
	catchUp_face_label: '{name}，{count}則貼文',
	catchUp_people_more: '+{count}',
	catchUp_people_less: '顯示較少的人',
	catchUp_gear_label: '管理此清單',
	catchUp_window_prompt: '顯示最近',
	catchUp_trending_title: '{list}中的熱門',
	catchUp_trending_count: '{count}則貼文',
	catchUp_across_title: '你的所有清單',
	catchUp_across_body: '此時間窗口內，追蹤中有{posts}不在{list}裡。',
	catchUp_across_body_more: '此時間窗口內，追蹤中至少有{posts}不在{list}裡。我們只查看了最新的一頁。',
	catchUp_across_link: '補看追蹤',
	catchUp_across_dismiss: '永久關閉「你的所有清單」'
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
	...searchI18nZhTw,
	...pageCopy,
	...shellNavNew,
	...areaFilterZhTw,
	...catchUpNew,
	...catchUpSettings,
	...catchUpViewNew
};
