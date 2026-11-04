import { get } from 'svelte/store';
import { resolvePlaceLink, type PlaceDetails } from '$lib/api/places';
import type { PlaceGroup } from '$lib/api/placesFeed';
import { settings } from '$lib/stores/settings';

/**
 * Near-viewport place resolution for the places tabs.
 *
 * The packer only lays tiles out; deciding *when* a place may be looked up is
 * the request budget's business (STYLE_GUIDE "Request budget": nothing per
 * card on mount, near-viewport only), so it lives here instead of in a layout
 * component. Each group is resolved once, when its tile comes within ~one
 * screen of the viewport, through `resolvePlaceLink` (Nominatim, 1 req/s,
 * cached 24h); a failed lookup is remembered as `null` so it is not retried
 * on every scroll.
 *
 * Usage: one instance per page that lists places.
 *
 * ```svelte
 * const places = new PlaceResolver();
 * <div class="masonry-item" use:places.whenVisible={group}>
 *   <PlaceTile {group} place={places.resolved[group.key] ?? null} />
 * </div>
 * ```
 */
export class PlaceResolver {
	/** Resolved place per group key; `null` means "looked up, nothing found". */
	resolved = $state<Record<string, PlaceDetails | null>>({});

	/** Keys already requested, so a re-entering tile costs no second request. */
	#requested = new Set<string>();

	/** Look the group's place up once (no-op when there is no provider). */
	resolve = (group: PlaceGroup): void => {
		const provider = get(settings).mapsSearchProvider;
		if (!provider || this.#requested.has(group.key)) return;
		this.#requested.add(group.key);
		resolvePlaceLink(provider, group.link)
			.then((place) => (this.resolved[group.key] = place))
			.catch(() => (this.resolved[group.key] = null));
	};

	/** Svelte action: resolve the bound group's place as its tile nears the viewport. */
	whenVisible = (node: HTMLElement, group: PlaceGroup): { destroy: () => void } => {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					this.resolve(group);
					observer.disconnect();
				}
			},
			{ rootMargin: '100% 0px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	};
}
