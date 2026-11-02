/**
 * Theme color presets for Activity+.
 *
 * Light is built from the pixel-verified mock palette (`Ref/mocks/*`,
 * recorded in `.impeccable.md`): blue is the active/link colour, warm greys
 * carry the surfaces, and red appears only in the logo's "+" (`brandMark`).
 * Dark is the same system derived from the same semantic roles, with accents
 * lightened only as far as contrast requires (never a mechanical inversion).
 *
 * The `area*` roles are the Activity+ section identities (issue #105): one
 * hue family per area, shared by that area's Waffle item and its local
 * primary action. They are navigation/identity roles, never status roles:
 * error, warning and success keep their own tokens. The Light fills are the
 * maintainer-selected OKLCH L=.52 maximum-in-gamut set; the Dark fills are the
 * same hue/chroma raised one lightness step so a white label still clears
 * 4.5:1 while the fill itself clears 3:1 against the Dark card surface.
 *
 * Components read these through CSS custom properties; a literal hex in a
 * component is a defect (see `docs/Themes.md`). The one sanctioned exception is
 * the composer's decorative attach-row icon set (`ComposerCard.svelte`): four
 * fixed option colours, chosen by the maintainer, which encode the attach type
 * and are not theme or status roles. Do not tokenise them.
 */

export interface ThemeColors {
	/** Active/link colour: active tabs, links, primary buttons. */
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
	/** About-tab Contact card accent (issue #68). */
	accentOrange: string;
	/** People area identity (Waffle item + local primary action). */
	areaPeople: string;
	/** Groups area identity. */
	areaGroups: string;
	/** Notifications area identity (amber, distinct from the warning status). */
	areaNotifications: string;
	/** What's Hot area identity (purple). */
	areaWhatsHot: string;
	/** Gatherings area identity (green, distinct from the success status). */
	areaGatherings: string;
	/** Places and Lists area identity (red, distinct from the error status). */
	areaPlaces: string;
	/** Settings/Admin area identity (neutral). */
	areaSettings: string;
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
	// Area identities: OKLCH L=.52, maximum in-gamut chroma per hue, white label.
	areaPeople: '#a74900',
	areaGroups: '#0062d4',
	areaNotifications: '#8c5f00',
	areaWhatsHot: '#a400bc',
	areaGatherings: '#007f32',
	areaPlaces: '#c60004',
	areaSettings: '#636a72',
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
	// Same area hues and chroma as Light, raised one L step (.534-.566) so the
	// white label clears 4.5:1 and the fill clears 3:1 on the Dark card.
	areaPeople: '#b05111',
	areaGroups: '#0d68db',
	areaNotifications: '#91640c',
	areaWhatsHot: '#b323cb',
	areaGatherings: '#007f32',
	areaPlaces: '#d5211a',
	areaSettings: '#676e76',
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
