import { writable, get } from 'svelte/store';
import { ThemeNames, isThemeName, type ThemeName } from '$lib/themes';
import { FALLBACK_LOCALE, isLocaleCode, type LocaleCode } from '$lib/i18n/locales';
import { migrateStorageKey } from '$lib/storage';
import { normalizeStreamLink } from '$lib/api/gatherings';
import { auth } from '$lib/stores/auth';

/**
 * Client-side settings. Like the auth store, everything is persisted to
 * localStorage, so it is only
 * meaningful in the browser: never read during SSR (all readers guard on
 * `typeof localStorage`).
 *
 * Muting: the server owns the mute state of a post. `mutedStatusIds`
 * is an OBSERVATION LOG, not the account's mute list: an entry is recorded when
 * this browser's mute call to the server succeeds, so the settings view can show
 * what was muted here. A Mastodon server publishes no list of muted posts, so
 * posts muted elsewhere can never be enumerated, the settings view says so
 * rather than pretending the list is complete. Do not treat this array as the
 * source of truth, and never mute a post by writing it alone.
 *
 * `mutedUserIds` (persisted under the old app's `userMuteList` key) is still
 * device-only: account muting through megalodon (`muteAccount` / `unmuteAccount`)
 * is a follow-up.
 */
export interface SettingsState {
	themeName: ThemeName;
	/** App interface language (see `$lib/i18n`). */
	locale: LocaleCode;
	/** Multi-line (masonry) timeline mode; off = single column. */
	multiLineMode: boolean;
	/** Column cap when `multiLineMode` is on (1-4). */
	maximumNumberOfColumnsInMultiLineMode: number;
	/** Account ids muted on this device. */
	mutedUserIds: string[];
	/** Status ids this browser has muted on the server (see the note above). */
	mutedStatusIds: string[];
	/** Group providers: server domains or group handles that feed the suggested groups. */
	groupProviders: string[];
	/** Video call providers (Jitsi domains) that enable gathering video calls. */
	videoProviders: string[];
	/** Keyoxide instances used to verify linked identities on profiles. */
	identityProviders: string[];
	/** Creator livestream channels (Twitch, Picarto, …) for "Announce livestream". */
	streamLinks: string[];
	/** Event-server domains (Mobilizon for now) that feed the "Groups' events" tab. */
	eventProviders: string[];
	/** Nominatim instance for place search/lookup. Empty = Places feature off, same "off until configured" rule as every other provider. */
	mapsSearchProvider: string;
	/** XYZ tile URL template (`{z}/{x}/{y}`) for the map preview. Empty = text-only place cards, no tile fetches. */
	mapsTileTemplate: string;
	/**
	 * The area "Recommended places near …" is about (Places landing). Typed
	 * by the user and geocoded once on save; never from GPS. `null` = no
	 * area, the landing then ranks without a distance filter.
	 */
	mapsHomeArea: MapsHomeArea | null;
	/**
	 * The middle step of the catch-up window, in whole hours. The
	 * window is 1h, this value, 12h; the value is always an integer in
	 * `CATCH_UP_MIDDLE_MIN..CATCH_UP_MIDDLE_MAX`. Stored per server + account.
	 */
	catchUpMiddleHours: number;
	/** Respect the OS "reduce motion" preference for app animations. */
	reduceMotion: boolean;
	/** Master switch for browser (desktop) notifications. */
	desktopNotifications: boolean;
	/** Per notification type: show it in the in-app list (default on). */
	notificationInApp: Record<string, boolean>;
	/** Per notification type: raise a desktop notification (default on). */
	notificationDesktop: Record<string, boolean>;
}

const THEME_STORAGE_KEY = 'activityTheme';
const LOCALE_STORAGE_KEY = 'activityLocale';
// Earlier builds stored these under other names; copy them over once.
migrateStorageKey(THEME_STORAGE_KEY, ['cuckooTheme', 'theme']);
migrateStorageKey(LOCALE_STORAGE_KEY, ['cuckooLocale', 'locale']);
// Unprefixed keys kept as they are, so existing selections carry over.
const MULTI_LINE_STORAGE_KEY = 'multiLineMode';
const MAX_COLUMNS_STORAGE_KEY = 'maximumNumberOfColumnsInMultiLineMode';
const MUTED_USERS_STORAGE_KEY = 'userMuteList';
const MUTED_STATUSES_STORAGE_KEY = 'statusMuteList';
const GROUP_PROVIDERS_STORAGE_KEY = 'activityGroupProviders';
const VIDEO_PROVIDERS_STORAGE_KEY = 'activityVideoProviders';
const IDENTITY_PROVIDERS_STORAGE_KEY = 'activityIdentityProviders';
const STREAM_LINKS_STORAGE_KEY = 'activityStreamLinks';
const EVENT_PROVIDERS_STORAGE_KEY = 'activityEventProviders';
const MAPS_SEARCH_PROVIDER_STORAGE_KEY = 'activityMapsSearchProvider';
const MAPS_TILE_TEMPLATE_STORAGE_KEY = 'activityMapsTileTemplate';
const MAPS_HOME_AREA_STORAGE_KEY = 'activityMapsHomeArea';

export interface MapsHomeArea {
	/** Display name, e.g. "Berlin". */
	name: string;
	latitude: number;
	longitude: number;
}

function readHomeArea(): MapsHomeArea | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		const parsed = JSON.parse(localStorage.getItem(MAPS_HOME_AREA_STORAGE_KEY) ?? 'null') as MapsHomeArea | null;
		return parsed && typeof parsed.name === 'string' && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)
			? parsed
			: null;
	} catch {
		return null;
	}
}
const REDUCE_MOTION_STORAGE_KEY = 'activityReduceMotion';
const NOTIF_IN_APP_STORAGE_KEY = 'activityNotificationInApp';
const NOTIF_DESKTOP_STORAGE_KEY = 'activityNotificationDesktop';
const DESKTOP_NOTIFICATIONS_STORAGE_KEY = 'activityNotificationsEnabled';
// Earlier builds stored the toggle under this name; copy it over once.
migrateStorageKey(DESKTOP_NOTIFICATIONS_STORAGE_KEY, ['cuckooNotificationsEnabled']);

const DEFAULT_THEME_NAME: ThemeName = ThemeNames.LIGHT;
const DEFAULT_MULTI_LINE_MODE = true;
/**
 * Column ceiling. `0` is Auto: the measured band decides with no
 * user ceiling, and it is the default, so a browser that never stored a value
 * moves from the old fixed 3 to Auto. Stored manual values (1-4 before the Auto default)
 * stay as they were.
 */
export const MAX_COLUMNS_AUTO = 0;
export const MAX_COLUMNS_MAX = 10;
const DEFAULT_MAX_COLUMNS = MAX_COLUMNS_AUTO;

/** The setting as a ceiling for `waterfallColumnCount`: Auto is no ceiling. */
export function columnCeiling(maxColumns: number): number {
	return maxColumns === MAX_COLUMNS_AUTO ? Number.POSITIVE_INFINITY : maxColumns;
}

/** Catch-up window ends are fixed; the middle step is user-set in between. */
export const CATCH_UP_MIDDLE_MIN = 1;
export const CATCH_UP_MIDDLE_MAX = 12;
export const CATCH_UP_MIDDLE_DEFAULT = 6;
const CATCH_UP_MIDDLE_KEY = 'activityCatchUpMiddleHours';

/**
 * Coerce any input to a stored-safe middle step: finite numbers (or numeric
 * strings) are rounded to whole hours and clamped to 1-12; anything else
 * (NaN, null, garbage) falls back to the default. Never throws.
 */
export function clampCatchUpMiddleHours(value: unknown): number {
	const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
	if (typeof n !== 'number' || !Number.isFinite(n)) return CATCH_UP_MIDDLE_DEFAULT;
	return Math.min(CATCH_UP_MIDDLE_MAX, Math.max(CATCH_UP_MIDDLE_MIN, Math.round(n)));
}

/**
 * Storage key for the signed-in server + account (same owner shape as
 * `stores/notificationRead.ts`), or the unscoped key while signed out.
 */
function catchUpMiddleKey(): string {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		const server = (mastodonServerUri ?? '').replace(/\/+$/, '');
		const accountId = currentUserAccount?.id ?? '';
		return server && accountId
			? `${CATCH_UP_MIDDLE_KEY}:${server}:${accountId}`
			: CATCH_UP_MIDDLE_KEY;
	} catch {
		return CATCH_UP_MIDDLE_KEY;
	}
}

function readCatchUpMiddleHours(): number {
	return clampCatchUpMiddleHours(readString(catchUpMiddleKey()) ?? CATCH_UP_MIDDLE_DEFAULT);
}

function readString(key: string): string | null {
	if (typeof localStorage === 'undefined') return null;
	return localStorage.getItem(key);
}

function readThemeName(): ThemeName {
	const stored = readString(THEME_STORAGE_KEY);
	return stored && isThemeName(stored) ? stored : DEFAULT_THEME_NAME;
}

function readLocale(): LocaleCode {
	const stored = readString(LOCALE_STORAGE_KEY);
	return stored && isLocaleCode(stored) ? stored : FALLBACK_LOCALE;
}

function readBoolean(key: string, fallback: boolean): boolean {
	const raw = readString(key);
	if (raw === null) return fallback;
	// Older builds stored booleans as '1' / ''; keep those readable, not lost.
	if (raw === 'true' || raw === '1') return true;
	if (raw === 'false' || raw === '0' || raw === '') return false;
	return fallback;
}

function readNumber(key: string, fallback: number): number {
	const raw = readString(key);
	if (raw === null) return fallback;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function readStringArray(key: string): string[] {
	const raw = readString(key);
	if (raw === null) return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((item): item is string => typeof item === 'string')
			: [];
	} catch {
		return [];
	}
}

/** Read a persisted `Record<string, boolean>`; invalid entries are dropped. */
function readBooleanRecord(key: string): Record<string, boolean> {
	const raw = readString(key);
	if (raw === null) return {};
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		const out: Record<string, boolean> = {};
		for (const [name, value] of Object.entries(parsed)) {
			if (typeof value === 'boolean') out[name] = value;
		}
		return out;
	} catch {
		return {};
	}
}

/** Add/remove an id in a list, keeping it deduplicated. */
function toggleInList(list: string[], id: string, add: boolean): string[] {
	return add
		? list.includes(id)
			? list
			: [...list, id]
		: list.filter((entry) => entry !== id);
}

function createSettingsStore() {
	const store = writable<SettingsState>({
		themeName: readThemeName(),
		locale: readLocale(),
		multiLineMode: readBoolean(MULTI_LINE_STORAGE_KEY, DEFAULT_MULTI_LINE_MODE),
		maximumNumberOfColumnsInMultiLineMode: readNumber(MAX_COLUMNS_STORAGE_KEY, DEFAULT_MAX_COLUMNS),
		mutedUserIds: readStringArray(MUTED_USERS_STORAGE_KEY),
		mutedStatusIds: readStringArray(MUTED_STATUSES_STORAGE_KEY),
		groupProviders: readStringArray(GROUP_PROVIDERS_STORAGE_KEY),
		videoProviders: readStringArray(VIDEO_PROVIDERS_STORAGE_KEY),
		identityProviders: readStringArray(IDENTITY_PROVIDERS_STORAGE_KEY),
		streamLinks: readStringArray(STREAM_LINKS_STORAGE_KEY),
		eventProviders: readStringArray(EVENT_PROVIDERS_STORAGE_KEY),
		mapsSearchProvider: readString(MAPS_SEARCH_PROVIDER_STORAGE_KEY) ?? '',
		mapsTileTemplate: readString(MAPS_TILE_TEMPLATE_STORAGE_KEY) ?? '',
		mapsHomeArea: readHomeArea(),
		catchUpMiddleHours: readCatchUpMiddleHours(),
		reduceMotion: readBoolean(REDUCE_MOTION_STORAGE_KEY, false),
		desktopNotifications: readBoolean(DESKTOP_NOTIFICATIONS_STORAGE_KEY, false),
		notificationInApp: readBooleanRecord(NOTIF_IN_APP_STORAGE_KEY),
		notificationDesktop: readBooleanRecord(NOTIF_DESKTOP_STORAGE_KEY)
	});

	const { subscribe, update } = store;

	function persist(key: string, value: string): void {
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(key, value);
		}
	}

	return {
		subscribe,

		setTheme: (themeName: ThemeName) => {
			persist(THEME_STORAGE_KEY, themeName);
			update((state) => ({ ...state, themeName }));
		},

		setLocale: (locale: LocaleCode) => {
			persist(LOCALE_STORAGE_KEY, locale);
			update((state) => ({ ...state, locale }));
		},

		setMultiLineMode: (multiLineMode: boolean) => {
			persist(MULTI_LINE_STORAGE_KEY, JSON.stringify(multiLineMode));
			update((state) => ({ ...state, multiLineMode }));
		},

		setMaximumNumberOfColumns: (count: number) => {
			const clamped = Math.min(
				MAX_COLUMNS_MAX,
				Math.max(MAX_COLUMNS_AUTO, Math.round(count))
			);
			persist(MAX_COLUMNS_STORAGE_KEY, JSON.stringify(clamped));
			update((state) => ({ ...state, maximumNumberOfColumnsInMultiLineMode: clamped }));
		},

		muteUser: (userId: string) => {
			const next = toggleInList(get(store).mutedUserIds, userId, true);
			persist(MUTED_USERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, mutedUserIds: next }));
		},

		unmuteUser: (userId: string) => {
			const next = toggleInList(get(store).mutedUserIds, userId, false);
			persist(MUTED_USERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, mutedUserIds: next }));
		},

		/**
		 * Record a post this browser has just muted on the server. Call it only
		 * after the server call succeeded: the entry claims a server state.
		 */
		muteStatus: (statusId: string) => {
			const next = toggleInList(get(store).mutedStatusIds, statusId, true);
			persist(MUTED_STATUSES_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, mutedStatusIds: next }));
		},

		addGroupProvider: (entry: string) => {
			const value = entry.trim().replace(/^@/, '').toLowerCase();
			if (!value) return;
			const next = toggleInList(get(store).groupProviders, value, true);
			persist(GROUP_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, groupProviders: next }));
		},

		removeGroupProvider: (entry: string) => {
			const next = toggleInList(get(store).groupProviders, entry, false);
			persist(GROUP_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, groupProviders: next }));
		},

		addVideoProvider: (entry: string) => {
			const value = entry
				.trim()
				.replace(/^https?:\/\//i, '')
				.replace(/\/.*$/, '')
				.toLowerCase();
			if (!value) return;
			const next = toggleInList(get(store).videoProviders, value, true);
			persist(VIDEO_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, videoProviders: next }));
		},

		removeVideoProvider: (entry: string) => {
			const next = toggleInList(get(store).videoProviders, entry, false);
			persist(VIDEO_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, videoProviders: next }));
		},

		addIdentityProvider: (entry: string) => {
			const value = entry
				.trim()
				.replace(/^https?:\/\//i, '')
				.replace(/\/.*$/, '')
				.toLowerCase();
			if (!value) return;
			const next = toggleInList(get(store).identityProviders, value, true);
			persist(IDENTITY_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, identityProviders: next }));
		},

		removeIdentityProvider: (entry: string) => {
			const next = toggleInList(get(store).identityProviders, entry, false);
			persist(IDENTITY_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, identityProviders: next }));
		},

		/** Stores a normalized https channel URL; ignores anything unparseable. */
		addStreamLink: (entry: string) => {
			const value = normalizeStreamLink(entry);
			if (!value) return;
			const next = toggleInList(get(store).streamLinks, value, true);
			persist(STREAM_LINKS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, streamLinks: next }));
		},

		removeStreamLink: (entry: string) => {
			const next = toggleInList(get(store).streamLinks, entry, false);
			persist(STREAM_LINKS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, streamLinks: next }));
		},

		/** Stores a bare domain (scheme/path stripped), same normalization as video/identity providers. */
		addEventProvider: (entry: string) => {
			const value = entry
				.trim()
				.replace(/^https?:\/\//i, '')
				.replace(/\/.*$/, '')
				.toLowerCase();
			if (!value) return;
			const next = toggleInList(get(store).eventProviders, value, true);
			persist(EVENT_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, eventProviders: next }));
		},

		removeEventProvider: (entry: string) => {
			const next = toggleInList(get(store).eventProviders, entry, false);
			persist(EVENT_PROVIDERS_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, eventProviders: next }));
		},

		/** A bare domain (scheme/path stripped), or '' to turn the Places feature off. */
		setMapsSearchProvider: (entry: string) => {
			const value = entry
				.trim()
				.replace(/^https?:\/\//i, '')
				.replace(/\/.*$/, '')
				.toLowerCase();
			persist(MAPS_SEARCH_PROVIDER_STORAGE_KEY, value);
			update((state) => ({ ...state, mapsSearchProvider: value }));
		},

		/** The raw `{z}/{x}/{y}` template, or '' for text-only place cards. */
		setMapsTileTemplate: (template: string) => {
			const value = template.trim();
			persist(MAPS_TILE_TEMPLATE_STORAGE_KEY, value);
			update((state) => ({ ...state, mapsTileTemplate: value }));
		},

		/** Store the geocoded home area, or `null` to clear it. */
		setMapsHomeArea: (area: MapsHomeArea | null) => {
			if (typeof localStorage !== 'undefined') {
				if (area) localStorage.setItem(MAPS_HOME_AREA_STORAGE_KEY, JSON.stringify(area));
				else localStorage.removeItem(MAPS_HOME_AREA_STORAGE_KEY);
			}
			update((state) => ({ ...state, mapsHomeArea: area }));
		},

		/** Drop the record of a post unmuted on the server from this browser. */
		unmuteStatus: (statusId: string) => {
			const next = toggleInList(get(store).mutedStatusIds, statusId, false);
			persist(MUTED_STATUSES_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, mutedStatusIds: next }));
		},

		/**
		 * Set the catch-up middle step. The value is clamped to whole hours
		 * 1-12 (garbage becomes the default) before it is stored or published.
		 */
		setCatchUpMiddleHours: (hours: number) => {
			const catchUpMiddleHours = clampCatchUpMiddleHours(hours);
			persist(catchUpMiddleKey(), String(catchUpMiddleHours));
			update((state) => ({ ...state, catchUpMiddleHours }));
		},

		/** Re-read the per-account values after a login / account switch. */
		reloadAccountScoped: () => {
			update((state) => ({ ...state, catchUpMiddleHours: readCatchUpMiddleHours() }));
		},

		setReduceMotion: (reduceMotion: boolean) => {
			persist(REDUCE_MOTION_STORAGE_KEY, JSON.stringify(reduceMotion));
			update((state) => ({ ...state, reduceMotion }));
		},

		setNotificationInApp: (type: string, enabled: boolean) => {
			const next = { ...get(store).notificationInApp, [type]: enabled };
			persist(NOTIF_IN_APP_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, notificationInApp: next }));
		},

		setNotificationDesktop: (type: string, enabled: boolean) => {
			const next = { ...get(store).notificationDesktop, [type]: enabled };
			persist(NOTIF_DESKTOP_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, notificationDesktop: next }));
		},

		setDesktopNotifications: (desktopNotifications: boolean) => {
			persist(DESKTOP_NOTIFICATIONS_STORAGE_KEY, desktopNotifications ? 'true' : 'false');
			update((state) => ({ ...state, desktopNotifications }));
		}
	};
}

/**
 * Whether an in-app notification of `type` should be shown. Types are on by
 * default; only an explicit `false` hides them, so new server types keep
 * appearing after a client update.
 */
export function isNotificationInAppEnabled(state: SettingsState, type: string): boolean {
	return state.notificationInApp[type] !== false;
}

/** Whether a desktop notification of `type` should be raised. Default on. */
export function isNotificationDesktopEnabled(state: SettingsState, type: string): boolean {
	return state.notificationDesktop[type] !== false;
}

export const settings = createSettingsStore();

// Per-account values follow the signed-in owner: reload them when the
// server + account changes (login, logout, switch), as notificationRead does.
let lastCatchUpKey = catchUpMiddleKey();
try {
	auth.subscribe(() => {
		const key = catchUpMiddleKey();
		if (key === lastCatchUpKey) return;
		lastCatchUpKey = key;
		settings.reloadAccountScoped();
	});
} catch {
	// store unavailable (SSR / test): skip
}