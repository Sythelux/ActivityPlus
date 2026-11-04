/**
 * Motion tokens measured frame-by-frame from the 2013 reference how-to videos
 * (recorded at 24fps and 30fps).
 *
 * Keep durations here, not inline: several animations are choreographed
 * against each other (e.g. the circle drop sequence) and must stay in sync.
 * `src/lib/styles/theme.css` mirrors the ladder as custom properties
 * (`--motion-press` …) for CSS-declared entrances; this module stays the
 * source of truth for both.
 */

/** Decelerating "emphasized" curve, every reference move/grow settles, never bounces. */
export const EASE_OUT = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * The curve for colour, opacity and shadow. Those are effects, not travel, so
 * they run at a constant rate: an effect that visibly brakes draws the eye to
 * the wrong moment. Only the borrowed *principle* of splitting spatial from
 * effects motion, none of Material 3's values, springs or overshoot.
 */
export const EASE_LINEAR = 'linear';

/** Composer morph: collapsed feed card → centered sharebox (~7 frames @24fps). */
export const COMPOSER_MORPH_MS = 420;

/**
 * Hashtag-bandage flip (status card → hashtag view): the 620ms turn measured
 * from frames 01257→01298 of the reference, ported
 * as `transition: transform 620ms cubic-bezier(0.2,0,0,1)`.
 * `FLIP_EASE` is the repo's EASE_OUT: same curve, named by use.
 */
export const FLIP_MS = 620;
export const FLIP_EASE = EASE_OUT;
/** Page background dims (#f5f5f5 → #e5e5e5) while the sharebox is open. */
export const COMPOSER_BACKDROP_MS = 260;

/** Dropdowns (audience picker, circle picker) fade in over 2-4 frames. */
export const DROPDOWN_FADE_MS = 130;
/** Hover-intent before the Find-people circle picker opens on its own. */
export const HOVER_INTENT_MS = 250;

/**
 * The stamp ladder: three distances, not a duration table. A surface
 * either acknowledges a press or travels to the place it belongs, and both
 * take time proportional to how far they travel. Exits are shorter than
 * entries (media close is about 2:1), and the measured 420ms sharebox morph
 * and 620ms flip stay the ceiling, nothing here goes near them.
 */
export const PRESS_MS = 90;
/** A menu settles out of its trigger: the measured dropdown fade, named by distance. */
export const MENU_MS = DROPDOWN_FADE_MS;
/** A full-screen sheet or a flight to the middle of the screen. */
export const SHEET_MS = 320;
/** The chip's 1px settle shadow fading out, and the +1 count rolling. */
export const SETTLE_MS = 140;
/** Media close, roughly half the open flight. */
export const MEDIA_CLOSE_MS = 220;
/** Album navigation crossfades in place: browsing is one act, never a second flight. */
export const MEDIA_SWAP_MS = 120;
/** How far a pressed chip travels down (`:active`, so keyboard gets it too). */
export const PRESS_DEPTH_PX = 1;

/** A circle grows to this factor while a drag hovers it, and after creation. */
export const CIRCLE_GROW_SCALE = 1.45;
export const CIRCLE_GROW_MS = 200;

/** Circle drop choreography, all offsets relative to the drop. */
export const DROP = {
	/** Avatars enter at 10 o'clock and orbit counter-clockwise to their slot. */
	orbitMs: 340,
	/** Each following avatar trails the previous one by this much. */
	orbitStaggerMs: 40,
	/** Degrees between neighbouring avatars on the rim. */
	slotSpacingDeg: 30,
	/** "+N" badge fades in inside the circle… */
	badgeInAt: 700,
	/** …rises to sit on the rim at 12 o'clock… */
	badgeRiseMs: 420,
	/** …then fades out in place. */
	badgeOutAt: 1650,
	badgeOutMs: 170,
	/** Circle snaps back to normal size and shows the new count. */
	shrinkAt: 1880
} as const;

/** New circle "birth": grow, hold so the eye finds it, shrink. */
export const BIRTH = { growMs: 125, holdMs: 1100, shrinkMs: 125 } as const;

/** `<html>` class the "Reduce motion" setting toggles (see `+layout.svelte`). */
export const REDUCED_MOTION_CLASS = 'reduce-motion';

/**
 * True when the reader asked for stillness: either the OS preference or the
 * app's own "Reduce motion" setting, which only lands as the root
 * `.reduce-motion` class. Scripted flights must consult this, the CSS
 * blanket in `theme.css` silences CSS transitions and animations, but it can
 * never stop a Web Animations flight or a `scrollTo({ behavior: 'smooth' })`.
 */
export function prefersReducedMotion(): boolean {
	if (typeof window === 'undefined') return false;
	if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
	return typeof document !== 'undefined' && document.documentElement.classList.contains(REDUCED_MOTION_CLASS);
}

/** Resolve after `ms`, for sequencing choreographed steps. */
export function wait(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
