import { writable, get } from 'svelte/store';
import { ThemeNames, isThemeName, type ThemeName } from '$lib/themes';
import { TIMELINE_MAX_COLUMNS } from '$lib/constants';
import { FALLBACK_LOCALE, isLocaleCode, type LocaleCode } from '$lib/i18n/locales';
import { migrateStorageKey } from '$lib/storage';
import { normalizeStreamLink } from '$lib/api/gatherings';

/**
 * Client-side settings. Like the auth store, everything is persisted to
 * localStorage, so it is only
 * meaningful in the browser, never read during SSR (all readers guard on
 * `typeof localStorage`).
 *
 * Muting is currently LOCAL ONLY: entries land in `mutedUserIds` /
 * `mutedStatusIds` (persisted under the old app's `userMuteList` /
 * `statusMuteList` keys) but the server is not told. Wiring real Mastodon
 * muting through megalodon (`muteAccount` / `unmuteAccount` + status mute)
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
	/** Status ids muted on this device. */
	mutedStatusIds: string[];
	/** Group providers: server domains or group handles that feed the suggested groups. */
	groupProviders: string[];
	/** Video call providers (Jitsi domains) that enable gathering video calls. */
	videoProviders: string[];
	/** Keyoxide instances used to verify linked identities on profiles. */
	identityProviders: string[];
	/** Creator livestream channels (Twitch, Picarto, …) for "Announce livestream". */
	streamLinks: string[];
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

const DEFAULT_THEME_NAME: ThemeName = ThemeNames.LIGHT;
const DEFAULT_MULTI_LINE_MODE = true;
// Default behavior stays identical to the pre-settings rewrite: multi-line on,
// capped at the original TIMELINE_MAX_COLUMNS (3).
const DEFAULT_MAX_COLUMNS = TIMELINE_MAX_COLUMNS;
const MAX_COLUMNS_MIN = 1;
const MAX_COLUMNS_MAX = 4;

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
	if (raw === 'true') return true;
	if (raw === 'false') return false;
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
		streamLinks: readStringArray(STREAM_LINKS_STORAGE_KEY)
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
				Math.max(MAX_COLUMNS_MIN, Math.round(count))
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

		unmuteStatus: (statusId: string) => {
			const next = toggleInList(get(store).mutedStatusIds, statusId, false);
			persist(MUTED_STATUSES_STORAGE_KEY, JSON.stringify(next));
			update((state) => ({ ...state, mutedStatusIds: next }));
		}
	};
}

export const settings = createSettingsStore();