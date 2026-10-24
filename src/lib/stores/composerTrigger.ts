import { writable } from 'svelte/store';

/**
 * Shared composer open state: the collapsed card in the masonry
 * and the Topbar Share button both trigger the same expanded composer.
 * 'collapsed-card' = user clicked the masonry card (FLIP from card position)
 * 'topbar-share' = user clicked the topbar Share button (open centered, no FLIP)
 */
export const composerTrigger = writable<'collapsed-card' | 'topbar-share' | null>(null);

/**
 * How many page-level composers (the one in the timeline lake) are mounted.
 * The layout's fallback composer only answers a trigger while this is 0, so
 * Share works on every page without two composers opening at once.
 */
export const composerHosts = writable(0);
