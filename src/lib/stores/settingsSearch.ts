/**
 * The Settings search surface.
 *
 * `/settings` is strip-only now: the Menubar carries the categories and its
 * trailing magnifier is the one way into the cross-category search. The bar
 * lives in the root layout and the field lives in the `/settings` layout, so a
 * tiny store carries the request between them, the same shape
 * `composerTrigger` and `searchSurface` use, and deliberately one-way: the
 * magnifier opens the surface, the surface closes itself.
 */
import { writable } from 'svelte/store';

/** True while the search row is open above the pane. */
export const settingsSearchOpen = writable(false);

/** Opened by a Menubar action; the row focuses its field and stays until closed. */
export function openSettingsSearch(): void {
	settingsSearchOpen.set(true);
}

export function closeSettingsSearch(): void {
	settingsSearchOpen.set(false);
}
