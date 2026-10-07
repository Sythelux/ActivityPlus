/**
 * German message catalog, ported 1:1 from `src.bak/i18n/de.ts`. Missing
 * keys (lists/profile/new UI strings) fall back to English at lookup time.
 */
const oauth: Record<string, string> = {
	oauth_form_brand: 'Activity+',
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

// The classic verb lines the rewrite uses, mapped to the old app's
// translations for the equivalent actions (boost → repost, favourite →
// plus, follow).
const notificationsNew: Record<string, string> = {
	notifications_reposted_your_status: 'hat deinen Beitrag erneut geteilt',
	notifications_plussed_your_status: 'gefällt deinen Status',
};

// Groups, Fediverse group actors.
const communities: Record<string, string> = {
	groups_title: 'Gruppen',
	groups_sign_in: 'Melde dich an, um Gruppen zu durchsuchen.',
	groups_discover_head: 'Gruppen · Entdecken',
	groups_find_a_group: 'Gruppe finden',
	groups_create_group: 'Gruppe erstellen',
	groups_create_group_hint: 'Das Erstellen von Gruppen wird auf diesem Server nicht unterstützt.',
	groups_search_placeholder: 'Nach Gruppen-Handle suchen, z. B. books@example.org',
	groups_search_aria: 'Gruppen-Handle zum Suchen',
	groups_search_btn: 'Suchen',
	groups_searching: 'Suche…',
	groups_working: 'Wird ausgeführt…',
	groups_not_found: 'Keine Gruppe unter @{acct} gefunden.',
	groups_recommended_label: 'Vorschläge',
	groups_recommended_hint: 'Von deinen Gruppen-Anbietern, wähle eine zum Öffnen.',
	groups_result_label: 'Ergebnis',
	groups_join_btn: 'Beitreten',
	groups_leave_btn: 'Verlassen',
	groups_joined: 'Beigetreten',
	groups_public: 'Öffentlich',
	groups_posts_count: '{count} Beitrag | {count} Beiträge',
	groups_member_one: '{count} Mitglied',
	groups_member_many: '{count} Mitglieder',
	groups_view_group: 'Ansehen',
	groups_explainer_title: 'Wie Gruppen funktionieren',
	groups_explainer_body:
		'Gruppen sind Fediverse-Gruppenakteure. Beitreten heißt ihnen folgen; posten heißt @gruppe@domain in einem öffentlichen Beitrag erwähnen. Die Gruppe teilt den Beitrag dann mit allen Mitgliedern.',
	groups_loading: 'Lade diese Gruppe…',
	groups_failed_to_load: 'Diese Gruppe konnte nicht geladen werden.',
	groups_could_not_update_join: 'Beitrittsstatus konnte nicht aktualisiert werden.',
	groups_back_to_groups: 'Zurück zu Gruppen',
	groups_posts_section: 'Beiträge',
	groups_empty_timeline: 'Noch keine Beiträge in dieser Gruppe.',
	groups_post_by_mentioning: 'Poste hier, indem du @{acct} in einem öffentlichen Beitrag erwähnst.',
	groups_members_section: 'Mitglieder',
	groups_post_placeholder: 'In diese Gruppe posten…',
	groups_no_providers_hint: 'Füge in den Einstellungen Gruppen-Anbieter hinzu, um hier Vorschläge zu sehen.',
	groups_loading_suggestions: 'Vorschläge werden geladen…',
	groups_open_settings: 'Einstellungen öffnen',
	groups_no_matches: 'Keine Gruppen passen zu „{term}“',
	groups_menubar_more: 'Mehr',
	groups_menubar_more_title: 'Gruppen entdecken',
	groups_menubar_group_title: 'Gruppe: {name}',
	settings_page_sub: 'Deine Einstellungen. Alles hier wird auf diesem Gerät gespeichert.',
	settings_group_providers: 'Gruppen-Anbieter',
	settings_group_providers_sub: 'Server, die Gruppen anbieten, oder einzelne Gruppen-Handles. Sie füllen die Vorschläge auf der Gruppen-Seite. Nur auf diesem Gerät gespeichert.',
	settings_group_provider_placeholder: 'Server-Domain oder Gruppen-Handle, z. B. example.org',
	settings_group_provider_add: 'Hinzufügen',
	settings_group_provider_remove: 'Entfernen',
	settings_no_group_providers: 'Noch keine Gruppen-Anbieter.',
	settings_video_providers: 'Videoanruf-Anbieter',
	settings_video_providers_sub: 'Jitsi-Server für Videoanrufe bei Treffen. Anrufe bleiben aus, bis du einen hinzufügst. Nur auf diesem Gerät gespeichert.',
	settings_video_provider_placeholder: 'Jitsi-Domain, z. B. meet.jit.si',
	settings_no_video_providers: 'Noch keine Videoanruf-Anbieter.',
	settings_identity_providers: 'Identitätsprüfung (Keyoxide)',
	settings_identity_providers_sub: 'Eine Keyoxide-Instanz, mit der verknüpfte Konten (Matrix, XMPP, Bluesky, …) auf Profilen geprüft werden. Bleibt aus, bis du eine hinzufügst. Nur auf diesem Gerät gespeichert.',
	settings_identity_provider_placeholder: 'Keyoxide-Instanz, z. B. keyoxide.org',
	settings_no_identity_providers: 'Noch keine Identitätsprüfung eingerichtet.',
	settings_gathering_providers: 'Treffen-Anbieter',
	settings_gathering_providers_sub: 'Videoanrufe für Freunde und Gruppen, Livestreams für Creator. Der Button im Teilen-Feld wird aktiv, sobald einer eingerichtet ist.',
	settings_stream_links: 'Livestreams',
	settings_stream_links_sub: 'Dein Owncast-Server (selbst gehostet und Teil des Fediverse) oder dein Kanal auf Twitch oder Picarto. Fügt dem Teilen-Feld einen „Livestream ankündigen“-Button hinzu.',
	settings_stream_link_placeholder: 'Owncast-Server oder Kanal-Link, z. B. live.example.org oder twitch.tv/deinname',
	settings_no_stream_links: 'Noch keine Livestream-Kanäle.',
	profile_verify_identity: 'Verknüpfte Konten auf Keyoxide prüfen'
};

// Admin panel, English fallback until translated (lookup falls back to en, but explicit keys keep catalogs complete).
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

// List editor + list picker (docs/Animations.md).
const listsMotion: Record<string, string> = {
	lists_editor_people: 'Personen, denen du folgst',
	lists_editor_hint: 'Ziehe Personen in deine Listen, um ihnen zu folgen und mit ihnen zu teilen',
	lists_editor_selected: '{count} ausgewählt',
	lists_editor_no_following: 'Du folgst noch niemandem.',
	lists_editor_loading_people: 'Personen werden geladen…',
	lists_editor_could_not_add: 'Personen konnten nicht zu {title} hinzugefügt werden.',
	lists_create_dialog_title: 'Neue Liste',
	lists_create_empty: 'Leere Liste erstellen',
	lists_create_with_people: 'Liste mit {count} Person erstellen | Liste mit {count} Personen erstellen',
	lists_picker_add: 'Hinzufügen',
	lists_picker_create_new: 'Neue Liste erstellen',
	lists_picker_in_many: '{count} Listen',
	lists_picker_create_btn: 'Erstellen'
};

// Explore / What's Hot (issue #49).
const explore: Record<string, string> = {
	explore_title: 'Entdecken',
	explore_sign_in: 'Melde dich an, um das Fediverse zu erkunden.',
	explore_loading: 'Entdeckung wird geladen…',
	explore_empty: 'Hier gibt es noch nichts zu sehen.',
	explore_hot_title: 'Was gerade heiß ist',
	explore_hot_sub:
		'Beliebte Beiträge, direkt auf deinem Gerät gerankt, Interaktion, Unterhaltung, Aktualität und ein Diversitätsschritt, damit nicht immer dieselben Stimmen oben stehen.',
	explore_hot_loading: 'Wir suchen gerade nach Hit-Beiträgen…',
	explore_hot_empty: 'Zurzeit keine heißen Beiträge.',
	explore_hot_source_server: 'Gerankt aus den Trending-Posts dieses Servers.',
	explore_hot_source_synth:
		'Dieser Server hat keinen Trending-Posts-Endpunkt, heiße Beiträge wurden aus den öffentlichen Zeitleisten zusammengestellt.',
	explore_tags_title: 'Trending-Tags',
	explore_tags_sub: 'Worüber die Leute sprechen, mit den Nutzungen der letzten 7 Tage.',
	explore_tags_loading: 'Trending-Tags werden geladen…',
	explore_tags_empty: 'Auf diesem Server gibt es keine Trending-Tags.',
	explore_tags_select_hint: 'Wähle ein Tag, um seine Zeitleiste zu sehen.',
	explore_tags_history_empty: 'Noch keine Historie',
	explore_tags_uses: '{count} Nutzung | {count} Nutzungen',
	explore_tag_timeline_loading: 'Tag-Zeitleiste wird geladen…',
	explore_tag_timeline_empty: 'Noch keine Beiträge mit diesem Tag.',
	explore_people_title: 'Personen',
	explore_people_sub: 'Konten, denen du vielleicht folgen möchtest.',
	explore_people_loading: 'Personen werden geladen…',
	explore_people_empty: 'Zurzeit keine Vorschläge.',
	explore_people_source_suggestions: 'Vorschläge von diesem Server.',
	explore_people_source_directory:
		'Vorschläge sind hier nicht verfügbar, stattdessen das Profil-Verzeichnis.',
	explore_people_you_might_know: '{count} Person, die du kennen könntest | {count} Personen, die du kennen könntest',
	explore_people_server_title: 'Vorschläge deines Servers',
	explore_groups_title: 'Vorgeschlagene Gruppen',
	explore_groups_sub: 'Gruppen von deinen Anbietern, mach bei den Gesprächen mit.',
	explore_groups_empty:
		'Noch keine Gruppen-Vorschläge. Füge Gruppen-Anbieter in den Einstellungen hinzu.',
	explore_groups_open_settings: 'Einstellungen öffnen',
	explore_links_title: 'Trending-Links',
	explore_links_sub: 'Geschichten, die im Fediverse geteilt werden.',
	explore_links_loading: 'Trending-Links werden geladen…',
	explore_links_empty: 'Zurzeit keine Trending-Links.',
	explore_links_source_server: 'Aus den Trending-Links dieses Servers.',
	explore_links_source_synth:
		'Dieser Server hat keinen Trending-Links-Endpunkt, Links wurden aus öffentlichen Beiträgen zusammengefasst.',
	explore_links_shares: '{count} Mal geteilt',
	explore_trending: 'Im Trend',
	explore_see_all: 'Alle ansehen',
	explore_tile_discover: 'Entdecke das Fediverse',
	explore_tile_discover_sub: 'Sieh, worüber die Leute gerade sprechen.',
	explore_tile_verify: 'Verifiziere deine Identität',
	explore_tile_verify_sub:
		'Füge Profilfelder hinzu, damit andere wissen, dass es wirklich du bist.',
	explore_tile_move: 'Umziehen, ohne Follower zu verlieren',
	explore_tile_move_sub: 'Leite dein altes Konto hierher um und behalte deine Follower.',
	explore_rate_limited:
		'Der Server begrenzt die Anfragen, wir zeigen, was bereits da ist. Wir versuchen es gleich erneut.',
	explore_rate_limited_empty:
		'Der Server begrenzt die Anfragen. Noch nichts zu zeigen, versuche es in einer Minute erneut.'
};

const gatherings: Record<string, string> = {
	gatherings_title: 'Treffen',
	gatherings_start: 'Treffen',
	gatherings_needs_provider: 'Füge in den Einstellungen einen Videoanruf-Anbieter oder Livestream-Kanal hinzu',
	gatherings_post_text: 'Ich starte ein Treffen, komm dazu: {url}',
	gatherings_dm_text: 'Komm zu meinem Treffen: {url}',
	gatherings_announce_stream: 'Livestream ankündigen',
	gatherings_stream_post_text: 'Ich bin jetzt live, schau vorbei: {url}',
	gatherings_loading: 'Unterhaltungen werden geladen…',
	gatherings_empty: 'Noch keine privaten Unterhaltungen.',
	gatherings_pick: 'Wähle eine Unterhaltung.',
	gatherings_reply_placeholder: 'Private Nachricht senden…',
	gatherings_send: 'Senden',
	gatherings_video_call: 'Videoanruf',
	gatherings_open_new_tab: 'In neuem Tab öffnen',
	gatherings_failed: 'Unterhaltungen konnten nicht geladen werden.',
	gatherings_sign_in: 'Melde dich an, um deine Treffen zu sehen.'
};

const profileNewDe: Record<string, string> = {
	profile_photos: 'Fotos',
	profile_videos: 'Videos',
	profile_followers: 'Follower',
	profile_following_together: 'Gemeinsam gefolgt',
	profile_view_all: 'Alle anzeigen',
	profile_change_cover: 'Titelbild ändern',
	profile_change_profile_photo: 'Profilfoto ändern',
	profile_hide_from_feeds: 'Aus meinen Feeds ausblenden',
	profile_unhide_from_feeds: 'In meinen Feeds anzeigen',
	profile_complete_profile: 'Vervollständige dein Profil',
	profile_complete_profile_sub:
		'Füge ein Titelbild hinzu und erzähle deine Geschichte, damit man dich erkennt.',
	profile_no_photos: 'Noch keine Fotos.',
	profile_no_videos: 'Noch keine Videos.',
	profile_about_story: 'Geschichte',
	profile_about_basic_information: 'Basisinformationen',
	profile_about_links: 'Links',
	profile_about_people: 'Personen',
	profile_about_account_type: 'Kontotyp',
	profile_about_locked: 'Privates Konto',
	profile_account_type_bot: 'Automatisiertes Konto',
	profile_account_type_person: 'Person',
	profile_loading_photos: 'Fotos werden geladen…',
	profile_loading_videos: 'Videos werden geladen…',
	profile_failed_to_load_posts: 'Diese Beiträge konnten nicht geladen werden.',
	profile_load_more: 'Mehr laden',
	profile_saved: 'Profil erfolgreich gespeichert.',
	profile_save_failed: 'Das Profil konnte nicht gespeichert werden.',
	profile_complete_percent: '{percent}% vollständig',
	profile_complete_prev: 'Zurück',
	profile_complete_next: 'Weiter',
	profile_complete_upload_photo: 'Foto hochladen',
	profile_complete_go_about: 'Zu „Über"',
	profile_complete_step_avatar: 'Zeige dein Gesicht',
	profile_complete_step_avatar_sub: 'Hilf anderen, dich im Fediverse zu erkennen.',
	profile_complete_step_cover: 'Füge ein Titelbild hinzu',
	profile_complete_step_cover_sub: 'Gib deinem Profil einen Hintergrund.',
	profile_complete_step_story: 'Erzähl etwas über dich',
	profile_complete_step_story_sub: 'Schreibe eine kurze Biografie in dein Profil.',
	profile_complete_step_links: 'Füge deine Links hinzu',
	profile_complete_step_links_sub: 'Verlinke deine anderen Profile und Websites.',
	photo_picker_select_avatar: 'Profilfoto auswählen',
	photo_picker_select_cover: 'Titelbild auswählen',
	photo_picker_source_upload: 'Hochladen',
	photo_picker_source_your_photos: 'Deine Fotos',
	photo_picker_drop: 'Ziehe ein Foto hierher',
	photo_picker_or: 'Oder, wenn du möchtest…',
	photo_picker_choose: 'Foto von deinem Computer auswählen',
	photo_picker_uploading: 'Wird hochgeladen…',
	photo_picker_crop_hint_avatar:
		'Um das Bild zuzuschneiden, ziehe den Bereich unten und klicke dann auf „Als Profilfoto festlegen".',
	photo_picker_crop_hint_cover:
		'Um das Bild zuzuschneiden, ziehe den Bereich unten und klicke dann auf „Speichern".',
	photo_picker_rotate_left: 'Nach links drehen',
	photo_picker_rotate_right: 'Nach rechts drehen',
	photo_picker_set_avatar: 'Als Profilfoto festlegen',
	photo_picker_save: 'Speichern',
	photo_picker_close: 'Schließen',
	photo_picker_error: 'Das Bild konnte nicht gespeichert werden. Versuche eine kleinere Datei.',
	photo_picker_no_photos: 'Keine eigenen Fotos zur Auswahl.'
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
	...listsMotion,
	...explore,
	...gatherings,
	...profileNewDe
};