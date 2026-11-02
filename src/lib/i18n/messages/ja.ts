/**
 * Japanese message catalog, ported 1:1 from `src.bak/i18n/ja.ts`. Missing
 * keys (lists/profile/new UI strings) fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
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
	common_write_your_warning_here: 'ここに警告を書いてください',
	common_sign_in: 'サインイン',
	common_retry: '再試行',
	common_loading: '読み込み中…',
	common_sign_in_to_view: 'このページを見るにはサインインしてください。',
	common_error: '問題が発生しました。'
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
	statusCard_add_photos: '画像を追加',

	// Long-post clamp (#60).
	statusCard_expand_post: 'もっと見る',
	statusCard_collapse_post: '閉じる',
	// Inline video player (#97).
	statusCard_video_play: '再生',
	statusCard_video_pause: '一時停止',
	statusCard_video_mute: 'ミュート',
	statusCard_video_unmute: 'ミュート解除',
	statusCard_video_fullscreen: '全画面',
	statusCard_video_exit_fullscreen: '全画面を終了',
	statusCard_video_seek: 'シーク',
	statusCard_video_volume: '音量'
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
	settings_columns_auto: '自動',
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

// The classic verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'ブースト',
	notifications_plussed_your_status: 'お気に入り',
	notifications_filter_all: 'すべて',
	notifications_filter_mentions: 'メンション',
	notifications_filter_faved: 'お気に入り',
	notifications_filter_boosted: 'ブースト',
	notifications_empty_mentions: 'メンションはまだありません。',
	notifications_empty_mentions_hint: '誰かがあなたにメンションすると、その投稿がここに表示されます。',
	notifications_empty_faved: 'お気に入りはまだありません。',
	notifications_empty_faved_hint: '誰かがあなたの投稿をお気に入りにすると、ここに表示されます。',
	notifications_empty_boosted: 'ブーストはまだありません。',
	notifications_empty_boosted_hint: '誰かがあなたの投稿をブーストすると、ここに表示されます。',
};

// Shell navigation words added by the rewrite (issue #105).
const shellNavNew: Record<string, string> = {
	nav_admin: '管理',
};

// Groups: Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: 'コミュニティ',
	groups_sign_in: 'コミュニティを閲覧するにはサインインしてください。',
	groups_discover_head: 'グループ · 見つける',
	groups_find_a_group: 'グループを探す',
	groups_create_group: 'グループを作成',
	groups_create_group_hint: 'このサーバーではグループの作成はサポートされていません。',
	groups_search_placeholder: 'コミュニティのハンドルで検索（例: books@example.org）',
	groups_search_aria: '検索するコミュニティのハンドル',
	groups_search_btn: '検索',
	groups_searching: '検索中…',
	groups_working: '処理中…',
	groups_not_found: '@{acct} にコミュニティが見つかりません。',
	groups_recommended_label: 'おすすめ',
	groups_recommended_hint: '人気のコミュニティサーバー。選ぶと検索します。',
	groups_result_label: '検索結果',
	groups_join_btn: '参加',
	groups_leave_btn: '退出',
	groups_joined: '参加済み',
	groups_public: '公開',
	groups_posts_count: '{count} 件の投稿',
	groups_member_one: '{count} 人',
	groups_member_many: '{count} 人',
	groups_view_group: '表示',
	groups_explainer_title: 'コミュニティのしくみ',
	groups_explainer_body:
		'コミュニティは Fediverse のグループアカウントです。参加とはフォローすること、投稿とは公開投稿で @group@domain に言及することです。オーナーはいません。誰かが新しい名前を言及すると新しいコミュニティが生まれます。',
	groups_loading: 'このコミュニティを読み込み中…',
	groups_failed_to_load: 'このコミュニティを読み込めませんでした。',
	groups_could_not_update_join: '参加状態を更新できませんでした。',
	groups_back_to_groups: 'コミュニティに戻る',
	groups_posts_section: '投稿',
	groups_empty_timeline: 'このコミュニティにはまだ投稿がありません。',
	groups_post_by_mentioning: '公開投稿で @{acct} に言及するとここに投稿できます。',
	groups_members_section: 'メンバー',
	groups_post_placeholder: 'このコミュニティに投稿…',
	groups_no_providers_hint: '設定でグループプロバイダーを追加すると、ここにおすすめが表示されます。',
	groups_loading_suggestions: 'おすすめを読み込み中…',
	groups_open_settings: '設定を開く',
	groups_no_matches: '「{term}」に一致するグループはありません。',
	groups_loading_more: 'さらに読み込み中…',
	groups_load_more_failed: '追加の候補を読み込めませんでした。',
	groups_load_more_end: 'プロバイダーからの候補はこれで全部です。',
	groups_menubar_more: 'もっと見る',
	groups_menubar_more_title: 'グループを見つける',
	groups_menubar_group_title: 'グループ: {name}',
	groups_search_community: 'コミュニティを検索',
	groups_search_community_aria: 'このグループの投稿を絞り込む',
	groups_see_all: 'すべて見る',
	groups_show_less: '表示を減らす',
	groups_join_to_post: '投稿やコメントにはこのコミュニティへの参加が必要です',
	groups_lemmy_source: '{domain} の最近の投稿を表示しています（読み取り専用）。',
	groups_lemmy_readonly_hint: '操作するにはコミュニティのインスタンスにサインインしてください',
	groups_lemmy_readonly_reason: 'このグループにはまだ参加していません。参加して投稿や操作をしましょう',
	groups_load_more: 'さらに読み込む',
	groups_mine_title: 'マイグループ',
	groups_mine_head: 'グループ · マイグループ',
	groups_mine_hint:
		'参加中のグループ一覧です。グループへの参加はそのグループアクターをフォローすることなので、グループのホスト先に関係なくここに表示されます。',
	groups_mine_loading: 'グループを読み込んでいます…',
	groups_mine_filter_placeholder: '名前またはハンドルで絞り込む',
	groups_mine_filter_aria: '名前またはハンドルでグループを絞り込む',
	groups_mine_empty: 'まだどのグループにも参加していません。',
	groups_mine_empty_hint:
		'グループはフォローしているアカウントなので、このサーバーでも別のサーバーでもここに表示されます。参加すればここに並び、次のサインイン時にも残っています。',
	groups_mine_browse_suggested: 'おすすめのグループを見る',
	groups_suggested_head: 'グループ · おすすめ',
	groups_servers_title: 'サーバー',
	groups_servers_head: 'グループ · サーバー',
	groups_server_title: '{domain} のグループ',
	groups_server_empty: '{domain} のグループにはまだ参加していません。',
	groups_menubar_mine: 'マイグループ',
	groups_menubar_mine_title: '参加中のグループ',
	groups_menubar_suggested: 'おすすめ',
	groups_menubar_suggested_title: '新しいグループを探して参加する',
	groups_menubar_server_title: '{domain} のあなたのグループ',
	groups_recheck: '再確認',
	groups_recheck_title: 'まだグループかどうかを確認します',
	groups_recheck_running: '再確認しています…',
	groups_recheck_none: '再確認するものはありません。'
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
	explore_sign_in: 'サインインしてフェディバースを探索しましょう。',
	explore_loading: '探索情報を読み込んでいます…',
	explore_empty: 'まだ表示できるものはありません。',
	explore_hot_title: '急上昇',
	explore_hot_sub:
		'人気の投稿をこの端末でランキング：エンゲージメント・会話・鮮度に加え、同じ声ばかり上がらないよう多様性も加味します。',
	explore_hot_loading: '急上昇コンテンツを探しています…',
	explore_hot_empty: '現在表示できる急上昇投稿はありません。',
	explore_hot_source_server: 'このサーバーの急上昇投稿からランキング。',
	explore_hot_source_synth:
		'このサーバーには急上昇投稿 API がありません。公開タイムラインからまとめました。',
	explore_tags_title: '急上昇ハッシュタグ',
	explore_tags_sub: '話題のタグと、直近7日間の使用数。',
	explore_tags_loading: '急上昇タグを読み込んでいます…',
	explore_tags_empty: 'このサーバーに急上昇タグはありません。',
	explore_tags_select_hint: 'タグを選ぶとタイムラインを表示します。',
	explore_tags_history_empty: '履歴はまだありません',
	explore_tags_uses: '{count} 回使用 | {count} 回使用',
	explore_tag_timeline_loading: 'タグのタイムラインを読み込んでいます…',
	explore_tag_timeline_empty: 'このタグの投稿はまだありません。',
	explore_people_title: 'おすすめの人',
	explore_people_sub: 'フォローしてもよさそうなアカウント。',
	explore_people_loading: '読み込んでいます…',
	explore_people_empty: '現在おすすめはありません。',
	explore_people_source_suggestions: 'このサーバーからのおすすめ。',
	explore_people_source_directory:
		'おすすめは利用できません。代わりにプロフィール一覧を表示しています。',
	explore_people_you_might_know: '知り合いかも：{count} 人 | 知り合いかも：{count} 人',
	explore_people_server_title: 'サーバーからのおすすめ',
	explore_groups_title: 'おすすめグループ',
	explore_groups_sub: 'プロバイダー経由のグループ。会話に参加しましょう。',
	explore_groups_empty: 'グループのおすすめはまだありません。設定でグループプロバイダーを追加してください。',
	explore_groups_open_settings: '設定を開く',
	explore_links_title: '急上昇リンク',
	explore_links_sub: 'フェディバース全体で共有されている話題。',
	explore_links_loading: '急上昇リンクを読み込んでいます…',
	explore_links_empty: '現在表示できる急上昇リンクはありません。',
	explore_links_source_server: 'このサーバーの急上昇リンクから。',
	explore_links_source_synth:
		'このサーバーには急上昇リンク API がありません。公開投稿から集計しました。',
	explore_links_shares: '{count} 回共有 | {count} 回共有',
	explore_trending: '急上昇',
	explore_see_all: 'すべて見る',
	explore_tile_discover: 'フェディバースを探索',
	explore_tile_discover_sub: '今の話題をチェックしよう。',
	explore_tile_verify: '本人確認をする',
	explore_tile_verify_sub: 'プロフィールフィールドを追加して、自分であると伝えよう。',
	explore_tile_move: 'フォロワーを失わずに移行',
	explore_tile_move_sub: '旧アカウントをここへリダイレクトして、フォロワーを守住。',
	explore_rate_limited:
		'サーバーがリクエストを制限しています。すでにある内容を表示します。すぐに再試行します。',
	explore_rate_limited_empty:
		'サーバーがリクエストを制限しています。まだ表示できるものはありません。1分後にもう一度お試しください。'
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