import { writable } from 'svelte/store';
import { ThemeNames, isThemeName, type ThemeName } from '$lib/themes';

/**
 * Client-side settings, ported from the old Vuex `appStatus.settings` store
 * (`src.bak/store/index.ts`). Like the auth store, everything is persisted to
 * localStorage, so it is only meaningful in the browser, never read during
 * SSR.
 */
export interface SettingsState {
	themeName: ThemeName;
}

const THEME_STORAGE_KEY = 'cuckooTheme';
// Legacy key from the old Vue app (src.bak/store/index.ts read `theme`). Read
// as a fallback so an existing selection carries over into the rewrite.
const LEGACY_THEME_STORAGE_KEY = 'theme';
const DEFAULT_THEME_NAME: ThemeName = ThemeNames.reference-2013;

function readThemeName(): ThemeName {
	if (typeof localStorage === 'undefined') return DEFAULT_THEME_NAME;
	const stored =
		localStorage.getItem(THEME_STORAGE_KEY) ?? localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
	return stored && isThemeName(stored) ? stored : DEFAULT_THEME_NAME;
}

function createSettingsStore() {
	const { subscribe, set } = writable<SettingsState>({ themeName: readThemeName() });

	return {
		subscribe,

		setTheme: (themeName: ThemeName) => {
			if (typeof localStorage !== 'undefined') {
				localStorage.setItem(THEME_STORAGE_KEY, themeName);
			}
			set({ themeName });
		}
	};
}

export const settings = createSettingsStore();