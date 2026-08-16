/**
 * Theme color presets, ported from the old Vue app
 * (`src.bak/themes/basecolor.ts` + `src.bak/themes/presets/*.ts`).
 *
 * A preset is the *merged* color set: the shared basecolor defaults overlaid
 * with the preset's own overrides, the same merge the old code produced with
 * `Object.assign({}, baseColor, preset.colorSet)`.
 */

export interface ThemeColors {
	/** Brand / primary accent color. */
	primary: string;
	/** Secondary accent color (links, focus states). */
	secondary: string;
	/** Positive states. */
	success: string;
	/** Warning states. */
	warning: string;
	/** Informational states. */
	info: string;
	/** Error states. */
	error: string;
	/** Text rendered on primary-colored surfaces. */
	alternateText: string;
	/** Placeholders, inactive tracks. */
	track: string;
	/** Primary text color. */
	text: string;
	/** Secondary / muted text color (metadata). */
	secondaryText: string;
	/** Disabled content. */
	disabled: string;
	/** App background. */
	background: string;
	/** Card / dialog / elevated surface background. */
	dialogBackground: string;
	/** Hairline borders between surfaces (porting addition, the old presets
	 * had no border token; the Svelte port derives it per preset). */
	border: string;
}

/** Shared defaults every preset starts from (was `src.bak/themes/basecolor.ts`). */
export const BASE_COLORS: ThemeColors = {
	primary: '#2196f3',
	secondary: '#ff4081',
	success: '#4caf50',
	warning: '#fdd835',
	info: '#2196f3',
	error: '#f44336',
	alternateText: '#ffffff',
	track: '#9e9e9e',
	text: 'rgba(0,0,0,.87)',
	secondaryText: 'rgba(0,0,0,.54)',
	disabled: 'rgba(0,0,0,.38)',
	background: '#f1f1f1',
	dialogBackground: '#fff',
	border: '#e0e0e0'
};

/** reference-2013, the default look (`src.bak/themes/presets/reference-2013.ts`). */
export const reference-2013_COLORS: ThemeColors = {
	...BASE_COLORS,
	primary: '#db4437',
	secondary: '#2b90d9',
	track: '#bdbdbd'
};

/** Dark, high-contrast night mode (`src.bak/themes/presets/dark.ts`). */
export const DARK_COLORS: ThemeColors = {
	...BASE_COLORS,
	primary: '#1976d2',
	secondary: '#ff4081',
	track: '#444b5d',
	text: 'rgba(255, 255, 255, 0.85)',
	secondaryText: '#606984',
	disabled: 'rgba(255, 255, 255, 0.3)',
	background: '#191b22',
	dialogBackground: '#282c37',
	border: '#393f4f'
};

/** Green Light, the old network look with green accents (`presets/greenlight.ts`). */
export const GREEN_LIGHT_COLORS: ThemeColors = {
	...reference-2013_COLORS,
	primary: '#0f9d58',
	secondary: '#0f9d58'
};

/** Cuckoo Hub, black surfaces, orange accents (`presets/cuckoohub.ts`). */
export const CUCKOO_HUB_COLORS: ThemeColors = {
	...DARK_COLORS,
	primary: '#FF9900',
	secondary: '#FF9900',
	text: '#fff',
	secondaryText: '#666',
	background: '#000',
	dialogBackground: '#1b1b1b',
	border: '#2a2a2a'
};