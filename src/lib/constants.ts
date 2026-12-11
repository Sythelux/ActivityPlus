/** The product name, used in page titles, the login screen and the OAuth app registration. */
export const APP_NAME = 'Activity+';

/**
 * Layout constants ported from the old Vue source
 * (`src.bak/constant/index.ts`, `UiWidthCheckConstants`).
 */
export const STATUS_CARD_MAX_WIDTH = 530;
export const STATUS_CARD_MIN_WIDTH = 356;
export const TIMELINE_WATER_FALL_GUTTER = 24;

/**
 * Desktop width of the left menu bar, aligned to the reference layout's 256px
 * sidebar (`w-64`).
 * The layout CSS mirrors this value (see `src/routes/+layout.svelte`); the
 * timeline waterfall no longer reads it: it measures its own container.
 */
export const MENU_BAR_DESKTOP_WIDTH = 256;


/**
 * Theme names re-exported from `$lib/themes` for parity with the old
 * `src.bak/constant/index.ts` `ThemeNames` constant.
 */
export { ThemeNames, type ThemeName } from './themes';

/**
 * Notification type constants: the `type` field values of a Mastodon
 * `Entity.Notification`, ported from the old Vue
 * `src.bak/constant/index.ts` `NotificationTypes`. Used by the
 * notification card/panel and the browser-notification emitter.
 */
export enum NotificationTypes {
	MENTION = 'mention',
	STATUS = 'status',
	REBLOG = 'reblog',
	FOLLOW = 'follow',
	FOLLOW_REQUEST = 'follow_request',
	FAVOURITE = 'favourite',
	POLL = 'poll',
	UPDATE = 'update',
	MOVE = 'move'
}
/**
 * Features shown greyed out as "coming soon" in the Topbar and the Waffle. They work, but they need
 * more testing before a release turns them on, and most need a second service configured in Settings
 * (event, video or maps provider; Groups needs a group provider only for posting). Empty the list to
 * enable them all.
 */
export const COMING_SOON_PATHS: readonly string[] = ['/events', '/groups', '/gatherings', '/places'];

/** True when the Topbar or Waffle destination `path` is greyed out as coming soon. */
export function isComingSoon(path: string): boolean {
	return COMING_SOON_PATHS.includes(path);
}
