import { writable } from 'svelte/store';

/**
 * Shared composer open state, the collapsed card in the masonry
 * and the Topbar Share button both trigger the same expanded composer.
 * 'collapsed-card' = user clicked the masonry card (FLIP from card position)
 * 'topbar-share' = user clicked the topbar Share button (open centered, no FLIP)
 */
export const composerTrigger = writable<'collapsed-card' | 'topbar-share' | null>(null);
