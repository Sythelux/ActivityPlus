/**
 * Theme color presets for Activity+.
 *
 * Light is built from the pixel-verified mock palette: blue is the active/link colour, warm greys
 * carry the surfaces, and red appears only in the logo's "+" (`brandMark`).
 * Dark is the same system derived from the same semantic roles, with accents
 * lightened only as far as contrast requires (never a mechanical inversion).
 *
 * The `areas` map is the Activity+ place identities: one
 * hue per area, and the same hue on both bars. Each area carries two tones,
 * never two hues: `fill` is a filled control's background (the area's local
 * primary action, its Waffle swatch) with a white label; `ink` is the same hue
 * and chroma drawn as text and a 3px rule on the chrome (the active
 * destination, the active Menubar tab). They are navigation/identity roles,
 * never status roles: error, warning and success keep their own tokens.
 *
 * Light fills are the maintainer-selected OKLCH L=.52 maximum-in-gamut set;
 * Light ink equals the fill there, because every one of those fills already
 * clears 4.5:1 on both bar surfaces. Dark fills are the same hue/chroma raised
 * one lightness step so a white label still clears 5:1 while the fill itself
 * clears 3:1 against the Dark card. Dark ink cannot be the fill, on #202123
 * the fills sit near 3:1, which is enough for a graphic and not for a 13px
 * label, so it is the same hue and chroma at L=.68, the smallest uniform step
 * that clears 4.5:1 on both bars (measured 4.94:1 to 5.96:1).
 *
 * Components read these through CSS custom properties; a literal hex in a
 * component is a defect (see `docs/Themes.md`). The one sanctioned exception is
 * the composer's decorative attach-row icon set (`ComposerCard.svelte`): four
 * fixed option colours, chosen by the maintainer, which encode the attach type
 * and are not theme or status roles. Do not tokenise them.
 */
import type { AreaId, AreaColours } from '$lib/areas';

export interface ThemeColors {
	/** Active/link colour: active tabs outside an area, links, primary buttons. */
	primary: string;
	/** Secondary accent: search button, hover and focus rings. */
	secondary: string;
	/** Positive states (the Share button, success toasts). */
	success: string;
	/** Warning states. */
	warning: string;
	/** Informational states. */
	info: string;
	/** Error states. */
	error: string;
	/** Text rendered on primary-coloured surfaces. */
	alternateText: string;
	/** Placeholders, inactive tracks, outline borders. */
	track: string;
	/** Primary text colour. */
	text: string;
	/** Secondary / muted text colour (metadata). */
	secondaryText: string;
	/** Disabled content. */
	disabled: string;
	/** App background. */
	background: string;
	/** Card / dialog / elevated surface background. */
	dialogBackground: string;
	/** Hairline borders between surfaces. */
	border: string;
	/** The "+" of the Activity+ logo, never used as a general accent. */
	brandMark: string;
	/** Decorative purple accent for the About "Links" card border. */
	accentPurple: string;
	/** About-tab Contact card accent. */
	accentOrange: string;
	/**
	 * Area identities: one hue per area, one entry per `AreaId`.
	 * `fill` is a filled control's background (its area action, its Waffle
	 * swatch) with a white label; `ink` is the same hue and chroma as a mark on
	 * a chrome surface (the active destination, its 3px underline, the active
	 * Menubar tab). Never two hues for one area.
	 */
	areas: Record<AreaId, AreaColours>;
	/** Label colour on any filled area action; white in both themes. */
	areaOnFill: string;
	/** The global composer's submit action (fixed green, not the success status). */
	composerSubmit: string;
	/** Label colour on the composer submit action; white in both themes. */
	composerOnFill: string;
	/**
	 * The `color-mix` darken endpoint (a hover darken, the composing-page dim).
	 * A mixing value only, never a fill; the same in both themes.
	 */
	shade: string;
	/** 64px global navigation bar surface. */
	topbarBackground: string;
	/** 48px contextual filter bar surface. */
	menubarBackground: string;
	/** Hover fill for chrome/menu rows (nav links, popover rows, waffle items). */
	surfaceHover: string;
	/** Resting fill of the top-bar search field (a sunken input, not a card). */
	inputBackground: string;
}

/** Light, the default, the 2013 look from the verified mocks. */
export const LIGHT_COLORS: ThemeColors = {
	primary: '#0058bd',
	secondary: '#4285f4',
	success: '#0f9d58',
	warning: '#f4b400',
	info: '#4285f4',
	error: '#d93025',
	alternateText: '#ffffff',
	track: '#c2c6d5',
	text: '#1b1c1c',
	secondaryText: '#424753',
	disabled: 'rgba(27, 28, 28, 0.38)',
	background: '#f5f5f5',
	dialogBackground: '#ffffff',
	border: '#e5e5e5',
	brandMark: '#db4437',
	accentPurple: '#9c27b0',
	accentOrange: '#ef6c00',
	// Area identities: one hue per area, two tones. Light ink is
	// the fill: every fill below also clears 4.5:1 as text on both bars.
	areas: {
		// home: teal, the everyday stream. Not the primary blue: Groups owns
		// that one, and two blues in one bar would be one hue on two areas.
		home: { fill: '#00787d', ink: '#00787d' },
		// profile: the person you are looking at (rose).
		profile: { fill: '#b80085', ink: '#b80085' },
		// explore: the map, olive/khaki.
		explore: { fill: '#6d6e00', ink: '#6d6e00' },
		// events: indigo, the calendar family.
		events: { fill: '#5a32ff', ink: '#5a32ff' },
		groups: { fill: '#0062d4', ink: '#0062d4' },
		people: { fill: '#a74900', ink: '#a74900' },
		notifications: { fill: '#8c5f00', ink: '#8c5f00' },
		'whats-hot': { fill: '#a400bc', ink: '#a400bc' },
		gatherings: { fill: '#007f32', ink: '#007f32' },
		// places: also Lists, one palette entry, two routes.
		places: { fill: '#c60004', ink: '#c60004' },
		// settings: also Admin, neutral, the only colourless-looking family.
		settings: { fill: '#636a72', ink: '#636a72' }
	},
	areaOnFill: '#ffffff',
	composerSubmit: '#007e44',
	composerOnFill: '#ffffff',
	// The darken endpoint for `color-mix` steps: not a surface, not a status.
	shade: '#000000',
	topbarBackground: '#fbf9f9',
	menubarBackground: '#f5f3f3',
	surfaceHover: '#f5f3f3',
	inputBackground: '#f1f1f1'
};

/** Dark, the same layout on near-black surfaces. */
export const DARK_COLORS: ThemeColors = {
	primary: '#7cacf8',
	secondary: '#a8c7fa',
	success: '#6dd58c',
	warning: '#fdd663',
	info: '#7cacf8',
	error: '#f28b82',
	// Accents are light in dark mode, so text on them must be dark.
	alternateText: '#0b1a33',
	track: '#5f6368',
	text: '#e6e6e6',
	secondaryText: '#a5a8b0',
	disabled: 'rgba(230, 230, 230, 0.38)',
	background: '#161718',
	dialogBackground: '#212224',
	border: '#34363a',
	brandMark: '#f28b82',
	accentPurple: '#d7a1e8',
	accentOrange: '#ffb36b',
	// Same hues and chroma as Light. Fills are raised one L step so the white
	// label clears 5:1 and the fill clears 3:1 against the Dark card; inks are
	// that hue and chroma at L=.68, the smallest uniform step that reads as a
	// 13px label on #202123 and #1b1c1e (4.94:1 to 5.96:1).
	areas: {
		home: { fill: '#00787d', ink: '#4aa9ae' },
		profile: { fill: '#c61d91', ink: '#f04fb7' },
		explore: { fill: '#6f7001', ink: '#9d9e43' },
		events: { fill: '#624bff', ink: '#8688ff' },
		groups: { fill: '#0d68db', ink: '#5097ff' },
		people: { fill: '#b05111', ink: '#dd7a42' },
		notifications: { fill: '#91640c', ink: '#be8f43' },
		'whats-hot': { fill: '#b323cb', ink: '#d952f2' },
		gatherings: { fill: '#007f32', ink: '#4cb161' },
		places: { fill: '#d5211a', ink: '#ff5545' },
		settings: { fill: '#676e76', ink: '#9299a2' }
	},
	// Filled area/composer actions keep white labels in Dark: the light accent
	// surfaces these sit on would otherwise demand dark text.
	areaOnFill: '#ffffff',
	composerSubmit: '#007e44',
	composerOnFill: '#ffffff',
	// Same endpoint as Light: the mix darkens whatever fill it is paired with.
	shade: '#000000',
	topbarBackground: '#1b1c1e',
	menubarBackground: '#202123',
	surfaceHover: '#2a2b2d',
	inputBackground: '#2b2c2f'
};
