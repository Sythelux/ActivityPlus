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
	// Boosters as a facepile (#101): label only, the faces carry the names.
	statusCard_boosted_by_prefix: 'ブーストした人:',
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
	drawer_search_placeholder: 'フェディバースを検索',
	drawer_search_result_people_label: 'ユーザー',
	drawer_search_result_hashtag_label: 'ハッシュタグ'
};

const settings: Record<string, string> = {
	settings_columns_auto: '自動',
	settings_muted_sub:
		'投稿のメニューからミュートした投稿はサーバー側でミュートされます。ユーザーのミュートはこのブラウザに保存されます。どちらの一覧も、このブラウザでミュートしたものだけを表示します。サーバーは完全な一覧を公開していません。',
	settings_no_muted_posts:
		'このアプリでミュートした投稿はまだありません。投稿のメニューからミュートすると、ここに表示されます。',
	settings_muted_posts_partial:
		'ここに表示されるのは、このブラウザでミュートした投稿だけです。サーバーは他にどの投稿がミュートされているかを公開しないため、それらはミュートされたままですが、ここには表示できません。',
	settings_unmute_failed: 'ミュートを解除できませんでした。接続を確認して、もう一度お試しください。',
	settings_muted_summary_posts: 'ここでミュートした投稿 {count} 件',
	settings_general_label: '一般',
	settings_choose_theme: 'テーマ:',
	settings_export_theme_color_set: 'エクスポート',
	settings_import_theme_color_set: 'インポート',
	settings_edit_theme_color_set: '編集',
	settings_delete_theme_color_set: '削除',
	settings_choose_language: '言語:',
	settings_theme_label: 'テーマ',
	settings_theme_light: 'ライト',
	settings_theme_dark: 'ダーク',
	settings_theme_system: 'システム',
	settings_search_kw_theme: 'テーマ, 色, ダーク, ライト, 外観',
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
	settings_changes_successfully_saved: '正常に変更されました！',

	// Settings > About: how the app was made.
	settings_about_made_title: 'これはどう作られたか',
	settings_about_made_body:
		'Activity+ は主に AI によって書かれ、人間が采配しました。指揮した人には、それを一人で書くスキルがありませんでした。これが作り方であり、粗い部分がそこにある理由です。',

	// Issue #128: the strip's magnifier opens the cross-category search.
	settings_search_placeholder: '設定を検索',
	settings_search_aria: '設定を検索',
	settings_search_clear: '検索を消去',
	settings_search_close: '検索を閉じる',
	settings_search_no_matches: '「{query}」に一致する設定はありません。',
	settings_search_count: '設定 1 件を表示 | 設定 {count} 件を表示'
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
	// すべて削除と Firefish 向けの代替表記（#169）。
	notifications_clear_all: 'すべて削除',
	notifications_clear_all_confirm:
		'すべての通知を削除しますか？元に戻せません。フォロー通知も一緒に削除されます。',
	notifications_clear_all_done: 'すべての通知を削除しました。',
	notifications_clear_all_failed: '通知を削除できませんでした。何も削除されていません。',
	notifications_mark_all_read: 'すべて既読にする',
	notifications_mark_all_read_confirm: 'すべての通知を既読にしますか？',
	notifications_mark_all_read_done: 'すべての通知を既読にしました。',
	notifications_mark_all_read_failed: '通知を既読にできませんでした。'
};

// Shell navigation words added by the rewrite (issue #105).
const shellNavNew: Record<string, string> = {
	nav_admin: '管理',
	// Issue #128: one Menubar tab on a status page.
	statuses_thread: 'スレッド'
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
	explore_tags_uses: '過去7日間に {count} 回使用 | 過去7日間に {count} 回使用',
	explore_tags_uses_compact: '{count} 回 · 7日間 | {count} 回 · 7日間',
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
	explore_end_of_list: 'このリストはここで終わりです。',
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

const searchI18nJa: Record<string, string> = {
	search_kind_person: "ユーザー",
	search_kind_post: "投稿",
	search_kind_tag: "ハッシュタグ",
	search_kind_event: "イベント",
	search_kind_place: "場所",
	search_kind_group: "グループ",
	search_hint_empty: "ユーザー・投稿・ハッシュタグを検索するには2文字以上入力してください。",
	search_searching: "検索中…",
	search_no_results: "見つかりません。別の語か Mastodon の演算子を試してください。",
	search_failed: "検索に失敗しました。接続を確認して再試行してください。",
	search_truncated: "ここに収まる以上の結果があります。Enter で完全な検索を開きます。",
	search_truncated_kind: "ここに収まる以上の{kind}があります。Enter で完全な検索を開きます。",
	search_clear: "検索をクリア",
	search_close: "検索を閉じる",
	search_result_count: "1 件 | {count} 件",
	search_panel_label: "検索結果",
	search_op_has: "has",
	search_op_has_desc: "添付を含む投稿だけを残します。",
	search_op_is: "is",
	search_op_is_desc: "閲覧注意・返信・引用の投稿だけを残します。",
	search_op_from: "from",
	search_op_from_desc: "一人の投稿だけに絞ります。自分の投稿は from:me。",
	search_op_language: "language",
	search_op_language_desc: "1 つの言語の投稿だけに絞ります。2 文字のコードで指定します。",
	search_op_before: "before",
	search_op_before_desc: "指定日より古い投稿だけ。",
	search_op_after: "after",
	search_op_after_desc: "指定日より新しい投稿だけ。",
	search_op_during: "during",
	search_op_during_desc: "ある日・ある月・ある年の投稿だけ。",
	search_op_in: "in",
	search_op_in_desc: "インデックスを選びます。すべて・自分の操作のみ・公開インデックス。",
	search_group_content: "投稿に含まれるもの",
	search_group_author: "誰が・どの言語",
	search_group_time: "いつ",
	search_group_scope: "どこを探すか",
	search_sigil_person: "ユーザー",
	search_sigil_person_desc: "ユーザーだけ。サーバーには文字として送られません。",
	search_sigil_post: "投稿",
	search_sigil_post_desc: "投稿だけ。",
	search_sigil_tag: "ハッシュタグ",
	search_sigil_tag_desc: "ハッシュタグだけ。",
	search_sigil_event: "イベント",
	search_sigil_event_desc: "名前でイベントを検索します。シギルだけなら最近のイベントを一覧します。",
	search_sigil_place: "場所",
	search_sigil_place_desc: "名前で場所を検索します。地図プロバイダが毎打鍵の負荷を禁じているため Enter が必要です。",
	search_sigil_group: "グループ",
	search_sigil_group_desc: "グループのハンドルを解決するか、設定したグループディレクトリを絞り込みます。",
	search_fix_operator_only: "キーワードを追加してください。演算子だけでは検索対象がありません。",
	search_fix_invalid_date: "この日付は読めません。2026、2026-01、2026-01-31 の形で指定してください。",
	search_fix_unknown_prefix: "このサーバーはその接頭辞を知らないため、語として検索します。",
	search_fix_invalid_language: "言語は de や en-US のようなコードです。これは語として検索します。",
	search_fix_unknown_value: "サーバーはこの値をサポートしていません。一覧から選んでください。",
	search_fix_unknown_sigil: "それは検索の種類ではありません。語として検索します。",
	search_sheet_title: "検索演算子",
	search_rail_title: "演算子",
	search_rail_open: "演算子を表示",
	search_rail_fix: "先に検索を直してください",
	search_values_title: "次の値",
	search_recent_title: "最近の検索",
	search_recent_clear: "クリア",
	search_reason_unsupported: "このサーバーでは検索できません。",
	search_reason_no_full_text: "このサーバーは投稿検索が無効です。ユーザーとハッシュタグは検索できます。",
	search_reason_no_status_search: "この種類のサーバーは投稿を検索しません。",
	search_reason_no_event_provider: "設定でイベントサーバーを追加すると、イベントを検索できます。",
	search_reason_no_maps_provider: "設定で場所検索プロバイダを追加すると、場所を検索できます。",
	search_reason_no_group_providers: "設定でグループサーバーやハンドルを追加すると、グループを検索できます。",
	search_reason_prefix_not_parsed: "このサーバーは {prefix} を解釈しないため、クエリに含めません。",
	search_note_gts_own_posts: "このサーバーは自分の投稿と自分宛の返信だけを検索します。",
	search_note_not_a_group: "そのアカウントはグループではなく個人です。",
	search_note_group_unresolved: "そのハンドルをグループとして解決できませんでした。",
	search_note_group_directory: "グループにはテキスト検索がないため、設定したディレクトリを絞り込みました。",
	search_note_group_enter: "グループディレクトリは Enter を押すと絞り込みます。",
	search_note_event_enter: "イベント検索は Enter を押すと実行されます。",
	search_page_title: "検索",
	search_page_results_for: "「{query}」の結果",
	search_kind_all: "すべて",
	search_scope_label: "結果を 1 種類に絞る",
	search_sign_in: "検索にはこのサーバーでログインしたアカウントが必要です。ユーザー、投稿、ハッシュタグを検索するにはログインしてください。",
	search_reason_sign_in: "検索するにはログインしてください。",
	search_pager_label: "結果のページ",
	search_page_previous: "前へ",
	search_page_next: "次へ",
	search_page_number: "ページ {page}",
	search_help: "ヘルプ",
	search_operators_title: "検索演算子",
	search_operators_sub: "このボックスが理解するクエリ言語と、このサーバーが答えられること。",
	search_note_event_listing: "検索を持たないイベントサーバーがあるため、その最近のイベントを絞り込みました。",
	search_note_pleroma_public: "このサーバーは公開投稿だけを検索します。",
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
const areaFilterJa: Record<string, string> = {
	filter_label: 'このページを絞り込む',
	filter_clear: '絞り込みを消去',
	filter_close: '絞り込みを閉じる',
	places_no_matches: '「{term}」に一致する場所はありません。',
};

// Catch up (issue #173): the bounded view of a feed.
const catchUpNew: Record<string, string> = {
	catchUp_action: '追いつく',
	catchUp_action_title: 'このフィードの直近1時間を区切りのある一覧として表示',
	catchUp_scope_title: '{feed}に追いつく',
	catchUp_feed_home: 'フォロー中',
	catchUp_posts: '{count}件の投稿 | {count}件の投稿',
	catchUp_people: '{count}人 | {count}人',
	catchUp_summary: '{people}の{posts}、{from}から{to}まで。',
	catchUp_empty: 'この期間に届いた投稿はありません。',
	catchUp_partial: '期間の一部しか読み込めませんでした。見つかった分を表示しています。',
	catchUp_done: '完了',
	catchUp_end: '最後まで表示しました。',
	catchUp_loading: 'フィードをさかのぼっています…',
	catchUp_failed: 'フィードを読み込めませんでした。',
	catchUp_feed_local: 'ローカル',
	catchUp_feed_public: '公開',
	catchUp_window_label: 'どこまで遡るか',
	catchUp_window_option_title: '直近{count}時間の投稿 | 直近{count}時間の投稿',
	catchUp_caught_up: 'すべて確認済みです!',
	catchUp_covers_complete: '{from}から{to}までを対象にしています。',
	catchUp_covers_partial: '{from}以降のみ確認できました。それ以前の投稿は含まれていない可能性があります。',
	catchUp_covers_unknown: 'フィードを読み込めなかったため、見逃した内容は分かりません。',
	catchUp_unreadable: '確認できませんでした'
};

/** Catch-up window setting (issue #183). */
const catchUpSettings: Record<string, string> = {
	settings_group_catch_up: '追いつく',
	settings_catch_up_middle: '追いつく期間',
	settings_catch_up_middle_hint: '「追いつく」期間の中間のステップ。固定の1時間と12時間の間で設定します。',
	settings_catch_up_hours_option: '{n}時間',
	settings_search_kw_catch_up: '追いつく, 期間, 時間, タイムライン, 見逃し',
	settings_catch_up_across: '「すべてのリスト」タイル',
	settings_catch_up_across_hint: 'リストの「追いつく」に表示され、リスト外で待っている投稿を示すタイルです。非表示にするとこのアカウントで隠れます。',
	settings_catch_up_across_restore: '再表示',
	settings_catch_up_across_shown: 'タイルは表示されています。',
	settings_search_kw_catch_up_tile: 'すべてのリスト, タイル, 非表示, 元に戻す, 再表示'
};

const catchUpViewNew: Record<string, string> = {
	catchUp_controls_label: '絞り込み、並べ替え、グループ化',
	catchUp_facets_label: '表示',
	catchUp_facet_all: 'すべて',
	catchUp_facet_original: 'オリジナル',
	catchUp_facet_reply: '返信',
	catchUp_facet_boost: 'ブースト',
	catchUp_facet_empty: 'この絞り込みに該当する投稿はありません。',
	catchUp_sort_label: '並べ替え',
	catchUp_sort_date: '日付',
	catchUp_sort_replies: '返信',
	catchUp_sort_likes: 'いいね',
	catchUp_sort_boosts: 'ブースト',
	catchUp_sort_density: '密度',
	catchUp_sort_asc: '昇順',
	catchUp_sort_desc: '降順',
	catchUp_group_label: 'グループ',
	catchUp_group_none: 'なし',
	catchUp_group_authors: '投稿者',
	catchUp_reset: 'リセット',
	catchUp_reset_title: '新しい順、グループなしに戻す',
	catchUp_order_changed: '表示は日付順ではありません。',
	catchUp_list_title: 'このリスト',
	catchUp_list_summary: '{name} · {people} · {posts}',
	catchUp_people_label: 'このリストの人、投稿が多い順',
	catchUp_face_label: '{name}、{count}件の投稿 | {name}、{count}件の投稿',
	catchUp_people_more: '+{count}',
	catchUp_people_less: '表示する人を減らす',
	catchUp_gear_label: 'このリストを管理',
	catchUp_window_prompt: '直近',
	catchUp_trending_title: '{list}のトレンド',
	catchUp_trending_count: '{count}件の投稿 | {count}件の投稿',
	catchUp_across_title: 'すべてのリスト',
	catchUp_across_body: 'この期間、フォロー中で{list}にない投稿は{posts}です。',
	catchUp_across_body_more: 'この期間、フォロー中で{list}にない投稿は少なくとも{posts}です。最新の1ページだけを確認しました。',
	catchUp_across_link: 'フォロー中で追いつく',
	catchUp_across_dismiss: '「すべてのリスト」を今後表示しない'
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
	...searchI18nJa,
	...pageCopy,
	...shellNavNew,
	...areaFilterJa,
	...catchUpNew,
	...catchUpSettings,
	...catchUpViewNew
};
