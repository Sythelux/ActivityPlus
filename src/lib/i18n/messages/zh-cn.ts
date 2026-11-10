/**
 * Simplified Chinese message catalog, ported 1:1 from
 * `src.bak/i18n/zh-cn.ts`. Missing keys (lists/profile/new UI strings)
 * fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
	oauth_login_hint: '授权登录',
	oauth_server_input_label: 'Mastodon 链接',
	oauth_please_input_server_url: '请输入 Mastodon 链接',
	oauth_please_input_correct_server_url: '请输入正确的 Mastodon 链接',
	oauth_register_app_error_message: '出错啦！检查一下目标链接是否正确吧',
	oauth_confirm_input: '确认'
};

const common: Record<string, string> = {
	common_status_visibility_public: '公开',
	common_status_visibility_unlisted: '不公开',
	common_status_visibility_private: '仅关注者',
	common_status_visibility_direct: '私信',
	common_status_visibility_public_desc: '所有人可见，并会出现在公共时间轴上',
	common_status_visibility_unlisted_desc: '所有人可见，但不会出现在公共时间轴上',
	common_status_visibility_private_desc: '只有关注你的用户能看到',
	common_status_visibility_direct_desc: '只有被提及的用户能看到',
	common_drag_and_drop_to_upload: '将文件拖放至此处开始上传',
	common_write_your_warning_here: '折叠部分的警告消息',
	common_sign_in: '登录',
	common_retry: '重试',
	common_loading: '正在加载…',
	common_sign_in_to_view: '登录后即可查看此页面。',
	common_error: '出了点问题。'
};

const statusCard: Record<string, string> = {
	// Boosters as a facepile (#101): label only, the faces carry the names.
	statusCard_boosted_by_prefix: '转发者：',
	statusCard_post_new_status_placeholder: '你最近有什么新鲜事要分享吗？',
	statusCard_reply_to_main_status: '发表评论…',
	statusCard_reply_to_replier: '回复',
	statusCard_cancel_post: '取消',
	statusCard_submit_post: '发布',
	statusCard_show_content: '显示内容',
	statusCard_hide_content: '隐藏内容',
	statusCard_mute_status: '忽略嘟文',
	statusCard_mute_status_confirm: '要忽略这条嘟文吗？',
	statusCard_do_mute_status_btn: '忽略',
	statusCard_cancel_mute_user_btn: '取消',
	statusCard_mute_user: '忽略用户',
	statusCard_mute_user_confirm: '要忽略该用户吗？',
	statusCard_do_mute_user_btn: '忽略',
	statusCard_delete_status: '删除',
	statusCard_delete_status_confirm: '要删除这条嘟文吗?',
	statusCard_do_delete_status_btn: '删除',
	statusCard_cancel_delete_status_btn: '取消',
	statusCard_originally_shared_by: '此信息最初是由{displayName}<span class="at-name">@{atName}</span>分享的',
	statusCard_sensitive_media_alert: '隐藏媒体内容 <br/> 点击显示',

	// Long-post clamp (#60).
	statusCard_expand_post: '显示更多',
	statusCard_collapse_post: '收起',
	// Inline video player (#97).
	statusCard_video_play: '播放',
	statusCard_video_pause: '暂停',
	statusCard_video_mute: '静音',
	statusCard_video_unmute: '取消静音',
	statusCard_video_fullscreen: '全屏',
	statusCard_video_exit_fullscreen: '退出全屏',
	statusCard_video_seek: '进度',
	statusCard_video_volume: '音量'
};

const drawer: Record<string, string> = {
	drawer_home: '主页',
	drawer_public: '公共',
	drawer_local: '本站时间轴',
	drawer_tag: '标签',
	drawer_profile: '个人资料',
	drawer_settings: '设置',
	drawer_logout: '注销',
	drawer_do_logout_message_confirm: '你确定要注销吗？',
	drawer_do_logout_message_yes: '是的',
	drawer_do_logout_message_no: '我只是手滑',
	drawer_to_host_instance: '打开当前实例站点',
	drawer_search_input_placeholder: '搜索',
	drawer_search_placeholder: '搜索 Fediverse',
	drawer_search_result_people_label: '用户',
	drawer_search_result_hashtag_label: '话题标签'
};

const settings: Record<string, string> = {
	settings_columns_auto: '自动',
	settings_muted_sub:
		'从嘟文菜单屏蔽的嘟文会在你的服务器上屏蔽；你屏蔽的用户保存在本浏览器中。两个列表都只显示在本浏览器中屏蔽的内容, , 你的服务器不公布完整列表。',
	settings_no_muted_posts:
		'还没有在本应用中屏蔽的嘟文。用嘟文的菜单屏蔽后，它会出现在这里。',
	settings_muted_posts_partial:
		'这里只列出你在本浏览器中屏蔽的嘟文。你的服务器不会公布其他被屏蔽的嘟文，所以它们仍处于屏蔽状态，但无法在这里显示。',
	settings_unmute_failed: '无法取消屏蔽。请检查网络连接后重试。',
	settings_muted_summary_posts: '{count} 条在此屏蔽的嘟文',
	settings_general_label: '常规',
	settings_choose_theme: '选择主题：',
	settings_theme_label: '主题',
	settings_theme_light: '浅色',
	settings_theme_dark: '深色',
	settings_theme_system: '跟随系统',
	settings_search_kw_theme: '主题, 颜色, 深色, 浅色, 外观',
	settings_choose_language: '选择语言：',
	settings_use_multi_line_mode: '使用多列布局模式：',
	settings_maximum_number_of_columns_in_multi_line_mode: '多列布局模式下的最大列数：',
	settings_show_sensitive_media_files: '总是显示被标记为敏感的媒体文件：',
	settings_auto_expand_spoiler_text: '总是显示被警告折叠的文本内容：',
	settings_auto_load_new_status: '总是自动加载新的嘟文：',
	settings_post_privacy: '嘟文默认可见范围：',
	settings_post_media_as_sensitive: '总是将我发送的媒体文件标记为敏感内容：',
	settings_only_mention_target_user: '回复时仅提及目标使用者',
	settings_stream_label: '信息流',
	settings_media_label: '媒体内容',
	settings_personality_label: '个性化',
	settings_publishing_label: '发布',
	settings_web_label: '站内',
	settings_changes_successfully_saved: '更改保存成功！',

	// Settings > About: how the app was made.
	settings_about_made_title: '这是如何制作的',
	settings_about_made_body:
		'Activity+ 主要是由 AI 编写的，由人类统筹。负责指挥的人并不具备独自编写它的技能。这就是它的制作方式，粗糙之处之所以在那里，也是因为这个。',

	// Issue #128: the strip's magnifier opens the cross-category search.
	settings_search_placeholder: '搜索设置',
	settings_search_aria: '搜索设置',
	settings_search_clear: '清除搜索',
	settings_search_close: '关闭搜索',
	settings_search_no_matches: '没有与“{query}”匹配的设置。',
	settings_search_count: '显示 1 项设置 | 显示 {count} 项设置'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: '没有更多啦！',
	timeLines_new_message_notice: '{count}条新信息',
	timeLines_whats_new_with_you: '你最近有什么新鲜事要分享吗？'
};

const postStatusDialog: Record<string, string> = {
	post_status_dialog_do_discard_message_confirm: '要舍弃这条信息吗？',
	post_status_dialog_do_keep_message: '保留',
	post_status_dialog_do_discard_message: '舍弃',
	post_status_dialog_text_character_limit_exceed: '内容超过500个字符的限制了'
};

const notifications: Record<string, string> = {
	notifications_someone_followed_you: '关注了你',
	notifications_mentioned_you: '提及了你',
	notifications_favourited_your_status: '喜欢了你的嘟文',
	notifications_boosted_your_status: '转发了你的嘟文'
};

// The classic verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: '转发了你的嘟文',
	notifications_plussed_your_status: '喜欢了你的嘟文',
	notifications_filter_all: '全部',
	notifications_filter_mentions: '提及',
	notifications_filter_faved: '喜欢',
	notifications_filter_boosted: '转发',
	notifications_empty_mentions: '还没有提及。',
	notifications_empty_mentions_hint: '有人提及你时，对应的嘟文会出现在这里。',
	notifications_empty_faved: '还没有喜欢。',
	notifications_empty_faved_hint: '有人喜欢你的嘟文时，它会出现在这里。',
	notifications_empty_boosted: '还没有转发。',
	notifications_empty_boosted_hint: '有人转发你的嘟文时，它会出现在这里。',
	// 全部清除及 Firefish 的替代说法（#169）。
	notifications_clear_all: '全部清除',
	notifications_clear_all_confirm: '清除所有通知？此操作无法撤销，关注通知也会一起被删除。',
	notifications_clear_all_done: '已清除所有通知。',
	notifications_clear_all_failed: '无法清除你的通知。没有删除任何内容。',
	notifications_mark_all_read: '全部标为已读',
	notifications_mark_all_read_confirm: '把所有通知标为已读？',
	notifications_mark_all_read_done: '已把所有通知标为已读。',
	notifications_mark_all_read_failed: '无法把通知标为已读。'
};

// Shell navigation words added by the rewrite (issue #105).
const shellNavNew: Record<string, string> = {
	nav_admin: '管理',
	// Issue #128: one Menubar tab on a status page.
	statuses_thread: '讨论串'
};

// Groups: Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: '社区',
	groups_sign_in: '登录后即可浏览社区。',
	groups_discover_head: '群组 · 发现',
	groups_find_a_group: '查找群组',
	groups_create_group: '创建群组',
	groups_create_group_hint: '此服务器不支持创建群组。',
	groups_search_placeholder: '按社区账号搜索，例如 books@example.org',
	groups_search_aria: '要搜索的社区账号',
	groups_search_btn: '搜索',
	groups_searching: '搜索中…',
	groups_working: '处理中…',
	groups_not_found: '在 @{acct} 未找到社区。',
	groups_recommended_label: '推荐',
	groups_recommended_hint: '热门社区服务器：选择其一即可搜索。',
	groups_result_label: '结果',
	groups_join_btn: '加入',
	groups_leave_btn: '退出',
	groups_joined: '已加入',
	groups_public: '公开',
	groups_posts_count: '{count} 篇帖子',
	groups_member_one: '{count} 位成员',
	groups_member_many: '{count} 位成员',
	groups_view_group: '查看',
	groups_explainer_title: '社区如何运作',
	groups_explainer_body:
		'社区是联邦宇宙的群组账号。加入社区就是关注它；向社区发帖就是在公开嘟文中提及 @group@domain。社区没有所有者。当有人提及一个新名字时，新的社区就诞生了。',
	groups_loading: '正在加载该社区…',
	groups_failed_to_load: '无法加载该社区。',
	groups_could_not_update_join: '无法更新加入状态。',
	groups_back_to_groups: '返回社区',
	groups_posts_section: '帖子',
	groups_empty_timeline: '这个社区还没有帖子。',
	groups_post_by_mentioning: '在公开嘟文中提及 @{acct} 即可在此发帖。',
	groups_members_section: '成员',
	groups_post_placeholder: '发帖到该社区…',
	groups_no_providers_hint: '在设置中添加群组提供者后，这里就会显示推荐。',
	groups_loading_suggestions: '正在加载推荐…',
	groups_open_settings: '打开设置',
	groups_no_matches: '没有与“{term}”匹配的群组。',
	groups_loading_more: '正在加载更多…',
	groups_load_more_failed: '无法加载更多建议。',
	groups_load_more_end: '这是你的提供方中的全部内容。',
	groups_menubar_more: '更多',
	groups_menubar_more_title: '发现群组',
	groups_menubar_group_title: '群组：{name}',
	groups_search_community: '搜索社区',
	groups_search_community_aria: '筛选该社区的帖子',
	groups_see_all: '查看全部',
	groups_show_less: '收起',
	groups_join_to_post: '加入该社区后即可发帖或评论',
	groups_lemmy_source: '正在显示来自 {domain} 的最新帖子（只读）。',
	groups_lemmy_readonly_hint: '请登录该社区所在的实例后再互动',
	groups_lemmy_readonly_reason: '你还没有加入该群组，加入后即可发帖和互动',
	groups_load_more: '加载更多',
	groups_mine_title: '我的群组',
	groups_mine_head: '群组 · 我的群组',
	groups_mine_hint: '你加入的所有群组。加入群组就是关注该群组演员，所以无论群组托管在哪台服务器上，都会出现在这里。',
	groups_mine_loading: '正在加载你的群组…',
	groups_mine_empty: '你还没有加入任何群组。',
	groups_mine_empty_hint:
		'群组就是你关注的账号，所以无论它在这台服务器上还是别的服务器上，都会出现在这里。加入一个，它就会留在这里，下次登录也还在。',
	groups_mine_browse_suggested: '浏览推荐的群组',
	groups_suggested_head: '群组 · 推荐',
	groups_servers_title: '服务器',
	groups_servers_head: '群组 · 服务器',
	groups_server_title: '{domain} 上的群组',
	groups_server_empty: '你还没有加入 {domain} 上的任何群组。',
	groups_menubar_mine: '我的群组',
	groups_menubar_mine_title: '你加入的群组',
	groups_menubar_suggested: '推荐',
	groups_menubar_suggested_title: '寻找并加入新的群组',
	groups_menubar_server_title: '你在 {domain} 上的群组',
	groups_recheck: '重新检查',
	groups_recheck_title: '向群组服务器确认这是否仍是群组',
	groups_recheck_running: '正在重新检查…',
	groups_recheck_none: '没有需要重新检查的内容。'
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
	explore_sign_in: '登录后即可探索联邦宇宙。',
	explore_loading: '正在加载发现内容…',
	explore_empty: '这里暂时没有内容。',
	explore_hot_title: '热门',
	explore_hot_sub:
		'在你的设备上为热门帖子排名：综合互动、讨论、时效，并做多样性处理，避免同样的声音霸榜。',
	explore_hot_loading: '正在寻找热门内容…',
	explore_hot_empty: '暂时没有热门帖子。',
	explore_hot_source_server: '根据本服务器的热门帖子排名。',
	explore_hot_source_synth: '本服务器没有热门帖子接口，已从公开时间线合成热门内容。',
	explore_tags_title: '热门标签',
	explore_tags_sub: '大家正在讨论的话题，含最近 7 天的使用量。',
	explore_tags_loading: '正在加载热门标签…',
	explore_tags_empty: '本服务器没有热门标签。',
	explore_tags_select_hint: '选择一个标签查看它的时间线。',
	explore_tags_history_empty: '暂无历史数据',
	explore_tags_uses: '最近 7 天 {count} 次使用 | 最近 7 天 {count} 次使用',
	explore_tags_uses_compact: '{count} 次 · 7 天 | {count} 次 · 7 天',
	explore_tag_timeline_loading: '正在加载标签时间线…',
	explore_tag_timeline_empty: '还没有带此标签的帖子。',
	explore_people_title: '人物',
	explore_people_sub: '你可能想关注的账号。',
	explore_people_loading: '正在加载推荐人物…',
	explore_people_empty: '暂时没有推荐。',
	explore_people_source_suggestions: '来自本服务器的推荐。',
	explore_people_source_directory: '此处无法获取推荐，改为显示个人资料目录。',
	explore_people_you_might_know: '你可能认识的 {count} 个人 | 你可能认识的 {count} 个人',
	explore_people_server_title: '服务器推荐',
	explore_groups_title: '推荐群组',
	explore_groups_sub: '来自你的提供方的群组，一起参与讨论。',
	explore_groups_empty: '暂无群组推荐。请在设置中添加群组提供方。',
	explore_groups_open_settings: '打开设置',
	explore_links_title: '热门链接',
	explore_links_sub: '联邦宇宙中正在被分享的内容。',
	explore_links_loading: '正在加载热门链接…',
	explore_links_empty: '暂时没有热门链接。',
	explore_links_source_server: '来自本服务器的热门链接。',
	explore_links_source_synth: '本服务器没有热门链接接口，已从公开帖子中聚合。',
	explore_links_shares: '{count} 次分享 | {count} 次分享',
	explore_end_of_list: '已到达此列表的末尾。',
	explore_trending: '趋势',
	explore_see_all: '查看全部',
	explore_tile_discover: '探索联邦宇宙',
	explore_tile_discover_sub: '看看大家正在讨论什么。',
	explore_tile_verify: '验证你的身份',
	explore_tile_verify_sub: '添加资料字段，让别人确认是你本人。',
	explore_tile_move: '迁移而不失去关注者',
	explore_tile_move_sub: '把旧账号重定向到这里，保住你的关注者。',
	explore_rate_limited: '服务器正在限制请求频率。先显示已有的内容，稍后会自动重试。',
	explore_rate_limited_empty: '服务器正在限制请求频率。暂时没有内容，请一分钟后重试。'
};

const searchI18nZhCn: Record<string, string> = {
	search_kind_person: "用户",
	search_kind_post: "帖子",
	search_kind_tag: "话题标签",
	search_kind_event: "活动",
	search_kind_place: "地点",
	search_kind_group: "群组",
	search_hint_empty: "输入至少两个字符即可搜索用户、帖子和话题标签。",
	search_searching: "正在搜索…",
	search_no_results: "没有找到结果，换个词或使用 Mastodon 运算符试试。",
	search_failed: "搜索失败，请检查网络后重试。",
	search_truncated: "结果太多，这里放不下。按 Enter 打开完整搜索。",
	search_truncated_kind: "{kind}的结果太多，这里放不下。按 Enter 打开完整搜索。",
	search_clear: "清除搜索",
	search_close: "关闭搜索",
	search_result_count: "1 个结果 | {count} 个结果",
	search_panel_label: "搜索结果",
	search_op_has: "has",
	search_op_has_desc: "只保留包含某种附件的帖子。",
	search_op_is: "is",
	search_op_is_desc: "只保留标记敏感、回复或引用他人的帖子。",
	search_op_from: "from",
	search_op_from_desc: "只看某人的帖子，自己的用 from:me。",
	search_op_language: "language",
	search_op_language_desc: "只保留一种语言的帖子，用两位语言代码。",
	search_op_before: "before",
	search_op_before_desc: "只保留早于该日期的帖子。",
	search_op_after: "after",
	search_op_after_desc: "只保留晚于该日期的帖子。",
	search_op_during: "during",
	search_op_during_desc: "只保留某一天、某个月或某一年的帖子。",
	search_op_in: "in",
	search_op_in_desc: "选择索引：全部、只限自己的互动、公开索引。",
	search_group_content: "帖子内容",
	search_group_author: "作者和语言",
	search_group_time: "时间",
	search_group_scope: "搜索范围",
	search_sigil_person: "用户",
	search_sigil_person_desc: "只看用户，绝不作为文字发给服务器。",
	search_sigil_post: "帖子",
	search_sigil_post_desc: "只看帖子。",
	search_sigil_tag: "话题标签",
	search_sigil_tag_desc: "只看话题标签。",
	search_sigil_event: "活动",
	search_sigil_event_desc: "按名字搜索活动，只输入标记就浏览最近的活动。",
	search_sigil_place: "地点",
	search_sigil_place_desc: "按名字搜索地点；因为地图服务禁止逐键请求，需要按 Enter。",
	search_sigil_group: "群组",
	search_sigil_group_desc: "解析群组句柄，或筛选已配置的群组目录。",
	search_fix_operator_only: "请加一个关键词，只有运算符时没有可搜索的内容。",
	search_fix_invalid_date: "这个日期读不出来，请用 2026、2026-01 或 2026-01-31。",
	search_fix_unknown_prefix: "服务器不认识这个前缀，因此当作普通词搜索。",
	search_fix_invalid_language: "语言代码类似 de 或 en-US，这一个将当作普通词搜索。",
	search_fix_unknown_value: "服务器不支持该值，请从列表中选择。",
	search_fix_unknown_sigil: "这不是搜索类型，将当作普通词搜索。",
	search_sheet_title: "搜索运算符",
	search_rail_title: "运算符",
	search_rail_open: "显示运算符",
	search_rail_fix: "请先修正查询",
	search_values_title: "下一个值",
	search_recent_title: "最近的搜索",
	search_recent_clear: "清除",
	search_reason_unsupported: "该服务器无法搜索这个。",
	search_reason_no_full_text: "该服务器关闭了帖子搜索，仍可搜索用户和话题标签。",
	search_reason_no_status_search: "这种服务器不搜索帖子。",
	search_reason_no_event_provider: "在设置中添加活动服务器后即可搜索活动。",
	search_reason_no_maps_provider: "在设置中添加地点搜索服务后即可搜索地点。",
	search_reason_no_group_providers: "在设置中添加群组服务器或句柄后即可搜索群组。",
	search_reason_prefix_not_parsed: "该服务器无法解析 {prefix}，因此不会包含在查询中。",
	search_note_gts_own_posts: "该服务器只搜索自己的帖子和对你的回复。",
	search_note_not_a_group: "该账号是个人账号，不是群组。",
	search_note_group_unresolved: "无法把该句柄解析为群组。",
	search_note_group_directory: "群组没有文本搜索，因此筛选了已配置的目录。",
	search_note_group_enter: "群组目录在按 Enter 后筛选。",
	search_note_event_enter: "按 Enter 后才会搜索活动。",
	search_page_title: "搜索",
	search_page_results_for: "“{query}” 的结果",
	search_kind_all: "全部",
	search_scope_label: "把结果限定为一种",
	search_sign_in: "搜索需要在这台服务器上登录的账号。登录后才能搜索用户、帖子和话题标签。",
	search_reason_sign_in: "登录后才能搜索。",
	search_pager_label: "结果分页",
	search_page_previous: "上一页",
	search_page_next: "下一页",
	search_page_number: "第 {page} 页",
	search_help: "帮助",
	search_operators_title: "搜索运算符",
	search_operators_sub: "这个输入框能理解的查询语言，以及该服务器能回答什么。",
	search_note_event_listing: "有活动服务器没有搜索，因此筛选了它最近的活动。",
	search_note_pleroma_public: "该服务器只搜索公开帖子。",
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
const areaFilterZhCn: Record<string, string> = {
	filter_label: '筛选此页面',
	filter_clear: '清除筛选',
	filter_close: '关闭筛选',
	places_no_matches: '没有与“{term}”匹配的地点。',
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
	...searchI18nZhCn,
	...pageCopy,
	...shellNavNew,
	...areaFilterZhCn
};