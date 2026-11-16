/**
 * The open group lookup.
 *
 * Groups → Suggested ends its Menubar strip with one action, "Find a group",
 * and the row it opens lives in the page whose results it feeds. A lookup is
 * not an area filter (it resolves a handle against remote providers instead of
 * narrowing tiles already loaded), so it keeps its own one-way flag next to
 * `areaFilter` rather than widening that store's `AreaFilterArea` type: the
 * route map `areaFilterFor` stays the only answer to "does this page have a
 * filter?", and `/groups/suggested` keeps answering `null`.
 *
 * The bar sets it, the row clears it.
 */
import { writable } from 'svelte/store';

export const groupLookupOpen = writable(false);

export function openGroupLookup(): void {
	groupLookupOpen.set(true);
}

export function closeGroupLookup(): void {
	groupLookupOpen.set(false);
}
