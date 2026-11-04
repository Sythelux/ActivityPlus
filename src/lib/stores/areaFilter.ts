/**
 * The open area filter.
 *
 * The bar lives in the root layout and the row lives in the page whose data it
 * narrows, so a tiny store carries the request between them, the same shape
 * `settingsSearch` and `composerTrigger` use, and deliberately one-way: the
 * magnifier opens the surface, the surface closes itself.
 *
 * It holds *which* area's filter is open rather than a boolean, because the tab
 * set is rebuilt per route and an area's magnifier must never open another
 * area's row.
 */
import { writable } from 'svelte/store';
import type { AreaFilterArea } from '$lib/areaFilter';

/** The area whose filter row is open, or `null`. */
export const areaFilterOpen = writable<AreaFilterArea | null>(null);

/** Opened by the strip's magnifier; the row focuses its field and stays until closed. */
export function openAreaFilter(area: AreaFilterArea): void {
	areaFilterOpen.set(area);
}

export function closeAreaFilter(): void {
	areaFilterOpen.set(null);
}
