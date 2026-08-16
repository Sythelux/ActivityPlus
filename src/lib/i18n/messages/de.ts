/**
 * German message catalog, ported 1:1 from `src.bak/i18n/de.ts`. Missing
 * keys (circles/profile/new UI strings) fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Cuckoo Plus',
	oauth_login_hint: 'Anmelden',
	oauth_server_input_label: 'Mastodon URL',
	oauth_please_input_server_url: 'Bitte Mastodon URL eingeben',
	oauth_please_input_correct_server_url: 'Bitte Mastodon URL überprüfen',
	oauth_register_app_error_message: 'Oops! Bitte Mastodon URL nochmals überprüfen',
	oauth_confirm_input: 'Bestätigen'
};

const common: Record<string, string> = {
	common_status_visibility_public: 'Öffentlich',
	common_status_visibility_unlisted: 'Privat',
	common_status_visibility_private: 'Nur Folgende',
	common_status_visibility_direct: 'Direktnachrichten',
	common_status_visibility_public_desc: 'In öffentlicher Zeitleiste teilen',
	common_status_visibility_unlisted_desc: 'Nicht in öffentlicher Zeitleiste teilen',
	common_status_visibility_private_desc: 'Nur mit den Folgers teilen',
	common_status_visibility_direct_desc: 'Nur mit erwähnten Freunden teilen',
	common_drag_and_drop_to_upload: 'Drag & Drop zum Hochladen',
	common_write_your_warning_here: 'Bitte hier Warnung schreiben'
};

const statusCard: Record<string, string> = {
	statusCard_post_new_status_placeholder: "Gibt's etwas Neues?",
	statusCard_reply_to_main_status: 'Kommentieren...',
	statusCard_reply_to_replier: 'Antworten',
	statusCard_cancel_post: 'Abbrechen',
	statusCard_submit_post: 'Tröt',
	statusCard_show_content: 'Mehr anzeigen',
	statusCard_hide_content: 'Weniger anzeigen',
	statusCard_mute_status: 'Stummschalten',
	statusCard_delete_status: 'Löschen',
	statusCard_delete_status_confirm: 'Möchtest du diesen Beitrag löschen?',
	statusCard_do_delete_status_btn: 'Löschen',
	statusCard_cancel_delete_status_btn: 'Abbrechen',
	statusCard_originally_shared_by:
		'Ursprünglich geteilt von {displayName}<span class="at-name">@{atName}</span>',
	statusCard_sensitive_media_alert: 'Ausgeblendeter Inhalt <br/> Tippen zum Anzeigen',
	statusCard_change_visibility: 'Sichtbarkeit ändern',
	statusCard_add_photos: 'Fotos hinzufügen'
};

const drawer: Record<string, string> = {
	drawer_home: 'Übersicht',
	drawer_public: 'Öffentlich',
	drawer_tag: 'Tag',
	drawer_local: 'Lokal',
	drawer_profile: 'Profil',
	drawer_settings: 'Einstellungen',
	drawer_logout: 'Abmelden',
	drawer_do_logout_message_confirm: 'Möchtest du abmelden?',
	drawer_do_logout_message_yes: 'Ja',
	drawer_do_logout_message_no: 'Nein',
	drawer_to_host_instance: 'Aktuelle Instanzseite öffnen',
	drawer_search_input_placeholder: 'Suchen',
	drawer_search_result_people_label: 'Leute',
	drawer_search_result_hashtag_label: 'Hashtag'
};

const settings: Record<string, string> = {
	settings_general_label: 'Allgemeines',
	settings_choose_theme: 'Themen',
	settings_export_theme_color_set: 'Exportieren',
	settings_import_theme_color_set: 'Importieren',
	settings_edit_theme_color_set: 'Bearbeiten',
	settings_delete_theme_color_set: 'Löschen',
	settings_choose_language: 'Sprache',
	settings_use_multi_line_mode: 'Mehrspaltiger Layout-Mode verwenden',
	settings_maximum_number_of_columns_in_multi_line_mode: 'Maximale Anzahl der Spalten im mehrspaltigen Layout-Mode',
	settings_show_sensitive_media_files: 'Sensible Medien immer anzeigen',
	settings_auto_expand_spoiler_text: 'Ausgeblendete Texte immer automatisch expandieren',
	settings_auto_load_new_status: 'Neue Beiträge immer automatisch laden',
	settings_post_privacy: 'Beitragssichtbarkeit',
	settings_post_media_as_sensitive: 'Medien immer als sensibel markieren',
	settings_only_mention_target_user: 'Nur für erwähnte Freunden sichtbar',
	settings_stream_label: 'Stream',
	settings_media_label: 'Medien',
	settings_personality_label: 'Individualität',
	settings_publishing_label: 'Veröffentlichung',
	settings_web_label: 'Web',
	settings_changes_successfully_saved: 'Änderungen gespeichert!'
};

const timeLines: Record<string, string> = {
	timeLines_no_load_more_status_notice: 'Das ist alles!',
	timeLines_new_message_notice: '{count} neue Beitrag | {count} neue Beiträge',
	timeLines_whats_new_with_you: "Gibt's etwas Neues?"
};

const postStatusDialog: Record<string, string> = {
	post_status_dialog_do_discard_message_confirm: 'Möchtest du diesen Beitrag verwerfen?',
	post_status_dialog_do_keep_message: 'Behalten',
	post_status_dialog_do_discard_message: 'Verwerfen',
	post_status_dialog_text_character_limit_exceed: 'Buchstabenbegrenzung von 500 überschritten'
};

const notifications: Record<string, string> = {
	notifications_someone_followed_you: 'folgt dir',
	notifications_mentioned_you: 'hat dich erwähnt',
	notifications_favourited_your_status: 'gefällt deinen Status',
	notifications_boosted_your_status: 'hat deinen Beitrag erneut geteilt'
};

// The the old network verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow → circle).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'hat deinen Beitrag erneut geteilt',
	notifications_plussed_your_status: 'gefällt deinen Status',
	notifications_added_you_to_a_circle: 'folgt dir'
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