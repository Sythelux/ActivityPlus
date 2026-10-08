import { writable } from 'svelte/store';

/**
 * Tracks which topbar popup is currently open.
 * Only one should be open at a time: opening one closes the other.
 * Values: 'waffle' | 'notification' | 'account' | null
 */
export const topbarPopup = writable<'waffle' | 'notification' | 'account' | null>(null);
