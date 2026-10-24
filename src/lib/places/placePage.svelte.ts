import { getContext, setContext } from 'svelte';
import { lookupPlace, type PlaceDetails } from '$lib/api/places';
import type { OsmType } from '$lib/api/geolinks';
import { placeLinkKey, scanPlaceReviewTag, scanHomeTimelineForPlaces, type PlacePost } from '$lib/api/placesFeed';
import { placeCommonsImages, type CommonsImage } from '$lib/api/commons';
import { summarizeOpeningHours, type OpeningHoursSummary } from './hours';

/**
 * Everything the place page's three tabs (About · Posts · Photos) share,
 * loaded once by `places/[osmType]/[id]/+layout.svelte` and read by the tab
 * pages through context. Posts are merged from the `#PlaceReview` tag, a few
 * home-timeline pages and your direct conversations, deduped by status id,
 * people you follow first.
 */
export class PlacePageState {
	place = $state<PlaceDetails | null>(null);
	posts = $state<Array<PlacePost & { followed: boolean }>>([]);
	commons = $state<CommonsImage[]>([]);
	hours = $state<OpeningHoursSummary | null>(null);
	loading = $state(true);
	error = $state<string | null>(null);
	/** The "Write a review" popup, opened from the header or the Review summary card. */
	reviewOpen = $state(false);

	/** Images attached to the place's posts, newest first. */
	readonly postMedia = $derived(
		this.posts.flatMap(({ status }) =>
			(status.reblog ?? status).media_attachments
				.filter((m) => m.type === 'image' && !(status.reblog ?? status).sensitive)
				.map((m) => ({ id: m.id, url: m.url, previewUrl: m.preview_url ?? m.url, alt: m.description ?? '' }))
		)
	);

	/** Merged-page variant (cover photo, map in the Contact card) when a Commons picture exists. */
	readonly merged = $derived(this.commons.length > 0);

	async load(searchProvider: string, osmType: OsmType, osmId: string, isCancelled: () => boolean): Promise<void> {
		this.loading = true;
		this.error = null;
		const targetKey = `osm:${osmType}:${osmId}`;
		try {
			const [details, home, tagged] = await Promise.all([
				lookupPlace(searchProvider, { osmType, osmId }),
				scanHomeTimelineForPlaces()
					.then((posts) => posts.map((p) => ({ ...p, followed: true })))
					.catch(() => []),
				scanPlaceReviewTag()
					.then((posts) => posts.map((p) => ({ ...p, followed: false })))
					.catch(() => [])
			]);
			if (isCancelled()) return;
			if (!details) {
				this.error = 'This place could not be found.';
				return;
			}
			this.place = details;
			const seen = new Set<string>();
			this.posts = [...home, ...tagged]
				.filter((p) => placeLinkKey(p.link) === targetKey && !seen.has(p.status.id) && seen.add(p.status.id))
				.sort((a, b) =>
					a.followed !== b.followed
						? a.followed
							? -1
							: 1
						: new Date(b.status.created_at).getTime() - new Date(a.status.created_at).getTime()
				);
			// Decoration loads after the page is usable.
			void summarizeOpeningHours(details.openingHours).then((h) => {
				if (!isCancelled()) this.hours = h;
			});
			void placeCommonsImages({ commons: details.commons, wikidata: details.wikidata }).then((imgs) => {
				if (!isCancelled()) this.commons = imgs;
			});
		} catch (e) {
			if (!isCancelled()) this.error = e instanceof Error ? e.message : 'Could not load this place.';
		} finally {
			if (!isCancelled()) this.loading = false;
		}
	}
}

const KEY = Symbol('place-page');

export function setPlacePage(state: PlacePageState): PlacePageState {
	return setContext(KEY, state);
}

export function getPlacePage(): PlacePageState {
	return getContext<PlacePageState>(KEY);
}
