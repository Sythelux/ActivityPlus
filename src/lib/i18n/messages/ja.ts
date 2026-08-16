/**
 * Japanese message catalog, ported 1:1 from `src.bak/i18n/ja.ts`. Missing
 * keys (circles/profile/new UI strings) fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Cuckoo Plus',
	oauth_login_hint: '連携ログイン',
	oauth_server_input_label: 'マストドンのURL',
	oauth_please_input_server_url: 'マストドンのURLを入力してください',
	oauth_please_input_correct_server_url: 'マストドンのURLを確認してください',
	oauth_register_app_error_message: '何かがおかしいです！ マストドンのURLを確認してください',
	oauth_confirm_input: '確認'
};

const common: Record<string, string> = {
	common_status_visibility_public: '公開',
	common_status_visibility_unlisted: '未収載',
	common_status_visibility_private: 'フォロワー限定',
	common_status_visibility_direct: 'ダイレクト',
	common_status_visibility_public_desc: '公開TLに投稿する',
	common_status_visibility_unlisted_desc: '公開TLで表示しない',
	common_status_visibility_private_desc: 'フォロワーだけに公開',
	common_status_visibility_direct_desc: 'メンションしたユーザーだけに公開',
	common_drag_and_drop_to_upload: 'ドラッグ＆ドロップでアップロード',
	common_write_your_warning_here: 'ここに警告を書いてください'
};

const statusCard: Record<string, string> = {
	statusCard_post_new_status_placeholder: '今なにしてる？',
	statusCard_reply_to_main_status: 'コメントを追加してください...',
	statusCard_reply_to_replier: '返信',
	statusCard_cancel_post: 'キャンセル',
	statusCard_submit_post: '送信',
	statusCard_show_content: '開く',
	statusCard_hide_content: '閉じる',
	statusCard_mute_status: '投稿をミュート',
	statusCard_mute_user: 'ユーザーをミュート',
	statusCard_delete_status: '削除',
	statusCard_delete_status_confirm: 'この投稿を削除してもよろしいですか？',
	statusCard_do_delete_status_btn: '削除',
	statusCard_cancel_delete_status_btn: 'キャンセル',
	statusCard_mute_status_confirm: 'この投稿をミュートしてもよろしいですか？',
	statusCard_do_mute_status_btn: 'ミュート',
	statusCard_cancel_mute_status_btn: 'キャンセル',
	statusCard_mute_user_confirm: 'このユーザーをミュートしてもよろしいですか？',
	statusCard_do_mute_user_btn: 'ミュート',
	statusCard_cancel_mute_user_btn: 'キャンセル',
	statusCard_originally_shared_by: '{displayName}<span class="at-name">@{atName}</span> さんから',
	statusCard_sensitive_media_alert: '隠されたメディア <br/> クリックで開きます',
	statusCard_change_visibility: '表示/非表示を切り替え',
	statusCard_add_photos: '画像を追加'
};

const drawer: Record<string, string> = {
	drawer_home: 'ホーム',
	drawer_public: 'パブリック',
	drawer_tag: 'タグ',
	drawer_local: 'ローカル',
	drawer_profile: 'プロフィール',
	drawer_settings: '設定',
	drawer_logout: 'ログアウト',
	drawer_do_logout_message_confirm: 'ログアウトしてもよろしいですか？',
	drawer_do_logout_message_yes: 'はい',
	drawer_do_logout_message_no: 'いいえ',
	drawer_to_host_instance: '現在のインスタンスを開く',
	drawer_search_input_placeholder: '検索',
	drawer_search_result_people_label: 'ユーザー',
	drawer_search_result_hashtag_label: 'ハッシュタグ'
};

const settings: Record<string, string> = {
	settings_general_label: '一般',
	settings_choose_theme: 'テーマ:',
	settings_export_theme_color_set: 'エクスポート',
	settings_import_theme_color_set: 'インポート',
	settings_edit_theme_color_set: '編集',
	settings_delete_theme_color_set: '削除',
	settings_choose_language: '言語:',
	settings_use_multi_line_mode: 'マルチカラムレイアウトを使う:',
	settings_maximum_number_of_columns_in_multi_line_mode: 'マルチカラムレイアウトの最大カラム数:',
	settings_show_sensitive_media_files: 'メディアを常に閲覧注意としてマークする:',
	settings_auto_expand_spoiler_text: '警告内容を自動的に表示する:',
	settings_auto_load_new_status: '新しい投稿を常に自動的に読み込む:',
	settings_post_privacy: '投稿の公開範囲:',
	settings_post_media_as_sensitive: '自分が投稿するメディアを常に閲覧注意 (NSFW) に設定する:',
	settings_only_mention_target_user: 'ターゲットユーザーのみをメンションする:',
	settings_stream_label: 'ストリーム',
	settings_media_label: 'メディア',
	settings_personality_label: 'パーソナリティ',
	settings_publishing_label: '投稿',
	settings_web_label: 'ウェブ',
	settings_changes_successfully_saved: '正常に変更されました！'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: 'すべての投稿を見ました。',
	timeLines_new_message_notice: '新しい投稿 {count} | 新しい投稿 {count}',
	timeLines_whats_new_with_you: '最近の出来事を共有してみましょう'
};

const postStatusDialog: Record<string, string> = {
	post_status_dialog_do_discard_message_confirm: 'この投稿を破棄しますか？',
	post_status_dialog_do_keep_message: '保持',
	post_status_dialog_do_discard_message: '破棄',
	post_status_dialog_text_character_limit_exceed: '文字数が500を超えています。'
};

const notifications: Record<string, string> = {
	notifications_someone_followed_you: 'さんがあなたをフォローしています',
	notifications_mentioned_you: '返信',
	notifications_favourited_your_status: 'お気に入り',
	notifications_boosted_your_status: 'ブースト'
};

// The the old network verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow → circle).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'ブースト',
	notifications_plussed_your_status: 'お気に入り',
	notifications_added_you_to_a_circle: 'さんがあなたをフォローしています'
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