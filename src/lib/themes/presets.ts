/**
 * Theme color presets for Activity+.
 *
 * Light is built from the pixel-verified mock palette (`Ref/mocks/*`,
 * recorded in `.impeccable.md`): blue is the active/link colour, warm greys
 * carry the surfaces, and red appears only in the logo's "+" (`brandMark`).
 * Dark is the same system inverted, with lighter accents so they keep their
 * contrast on dark surfaces.
 *
 * Many components still hardcode the light palette as hex literals; moving
 * them onto these tokens is what makes Dark apply everywhere (see
 * `docs/Themes.md`).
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
	accentOrange: '#ef6c00'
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
	accentOrange: '#ffb36b'
};
