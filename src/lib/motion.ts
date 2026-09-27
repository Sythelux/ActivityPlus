/**
 * Motion tokens measured frame-by-frame from the 2013 reference how-to videos
 * (`Ref/the old network - How-to/the old network; About circles` @24fps and
 * `the old network; Find people you know` @30fps). The wiki page
 * `docs/Animations.md` has the frame references behind every number.
 *
 * Keep durations here, not inline: several animations are choreographed
 * against each other (e.g. the circle drop sequence) and must stay in sync.
 */

/** Decelerating "emphasized" curve, every reference move/grow settles, never bounces. */
export const EASE_OUT = 'cubic-bezier(0.2, 0, 0, 1)';

/** Composer morph: collapsed feed card → centered sharebox (~7 frames @24fps). */
export const COMPOSER_MORPH_MS = 420;

/**
 * Hashtag-bandage flip (status card → hashtag view): the 620ms turn measured
 * from frames 01257→01298 of the reference (`Ref/mocks/stream/thread.html`
 * ports it verbatim as `transition: transform 620ms cubic-bezier(0.2,0,0,1)`).
 * `FLIP_EASE` is the repo's EASE_OUT, same curve, named by use.
 */
export const FLIP_MS = 620;
export const FLIP_EASE = EASE_OUT;
/** Page background dims (#f5f5f5 → #e5e5e5) while the sharebox is open. */
export const COMPOSER_BACKDROP_MS = 260;

/** Dropdowns (audience picker, circle picker) fade in over 2-4 frames. */
export const DROPDOWN_FADE_MS = 130;
/** Hover-intent before the Find-people circle picker opens on its own. */
export const HOVER_INTENT_MS = 250;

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

/** True when the user asked the OS for reduced motion, skip flights, keep state changes. */
export function prefersReducedMotion(): boolean {
	return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Resolve after `ms`, for sequencing choreographed steps. */
export function wait(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
