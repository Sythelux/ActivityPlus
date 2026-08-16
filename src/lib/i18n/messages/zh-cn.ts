/**
 * Simplified Chinese message catalog, ported 1:1 from
 * `src.bak/i18n/zh-cn.ts`. Missing keys (circles/profile/new UI strings)
 * fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: '布谷鸟 Plus',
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
	common_write_your_warning_here: '折叠部分的警告消息'
};

const statusCard: Record<string, string> = {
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
	statusCard_sensitive_media_alert: '隐藏媒体内容 <br/> 点击显示'
};

const drawer: Record<string, string> = {
	drawer_home: '主页',
	drawer_public: '公共',
	drawer_local: '本站时间轴',
	drawer_tag: '标签',
	drawer_profile: '个人资料',
	drawer_settings: '设置',
	drawer_logout: '注销',
	drawer_do_logout_message_confirm: '你确定要注销Cuckoo吗？',
	drawer_do_logout_message_yes: '是的',
	drawer_do_logout_message_no: '我只是手滑',
	drawer_to_host_instance: '打开当前实例站点',
	drawer_search_input_placeholder: '搜索',
	drawer_search_result_people_label: '用户',
	drawer_search_result_hashtag_label: '话题标签'
};

const settings: Record<string, string> = {
	settings_general_label: '常规',
	settings_choose_theme: '选择主题：',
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
	settings_changes_successfully_saved: '更改保存成功！'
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

// The the old network verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow → circle).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: '转发了你的嘟文',
	notifications_plussed_your_status: '喜欢了你的嘟文',
	notifications_added_you_to_a_circle: '关注了你'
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
	...notificationsNew
};