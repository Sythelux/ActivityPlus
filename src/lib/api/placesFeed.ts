/**
 * Collecting place-tagged posts from timelines (issue #67 §3 "Places page"
 * "Sources for the posts"). Mirrors `eventsFeed.ts`'s shape: scan a status
 * list, keep the ones with a detected place link, optionally parse a review
 * out of them. `#PlaceReview` tag-timeline scanning covers source #1 from
 * the doc; tags.pub (#2) and full-text search (#3) are deferred, both need
 * their own opt-in wiring (tags.pub: #54; search: server-dependent).
 */
import type { Entity } from 'megalodon';
import { getHomeTimeline, getAccountStatuses } from './index';
import { getTagTimeline } from './discovery';
import { detectPlaceLink, type DetectedPlaceLink } from './geolinks';
import { parsePlaceReview, type ReviewAspect, PLACE_REVIEW_TAG } from './placeReviews';

export interface PlacePost {
	status: Entity.Status;
	link: DetectedPlaceLink;
	review: ReviewAspect[] | null;
}

/** Plain-text content for parsing: strips tags so `Food ●●●` etc. match regardless of surrounding markup. */
function plainText(html: string): string {
	return html.replace(/<[^>]+>/g, ' ');
}

function toPlacePost(status: Entity.Status): PlacePost | null {
	const target = status.reblog ?? status;
	const link = detectPlaceLink(target.content);
	if (!link) return null;
	return { status, link, review: parsePlaceReview(plainText(target.content)) };
}

function collect(statuses: readonly Entity.Status[]): PlacePost[] {
	const out: PlacePost[] = [];
	for (const status of statuses) {
		const post = toPlacePost(status);
		if (post) out.push(post);
	}
	return out;
}

/** The `#PlaceReview` tag timeline, the Discover tab's main source. */
export async function scanPlaceReviewTag(limit = 40): Promise<PlacePost[]> {
	const tagged = await getTagTimeline(PLACE_REVIEW_TAG, limit);
	return collect(tagged);
}

/** A handful of home-timeline pages, "Your circles": places shared/reviewed by people you follow. */
export async function scanHomeTimelineForPlaces(pagesToScan = 3): Promise<PlacePost[]> {
	let all: Entity.Status[] = [];
	let maxId: string | undefined;
	for (let i = 0; i < pagesToScan; i++) {
		const page = await getHomeTimeline(maxId ? { max_id: maxId } : {});
		if (page.length === 0) break;
		all = all.concat(page);
		maxId = page[page.length - 1]?.id;
	}
	return collect(all);
}

/** One account's own statuses, "Your reviews". */
export async function scanAccountStatusesForPlaces(accountId: string): Promise<PlacePost[]> {
	const statuses = await getAccountStatuses(accountId, { limit: 40 });
	return collect(statuses);
}

/** A stable grouping key for a detected place link: the OSM id when there is one, else a fallback. */
export function placeLinkKey(link: DetectedPlaceLink): string {
	switch (link.kind) {
		case 'osm':
			return `osm:${link.osmType}:${link.osmId}`;
		case 'coordinates':
			// Rounded to ~1km: groups posts about "the same area" without a
			// reverse-geocode round-trip per post. Coordinate-only posts are a
			// fallback source anyway (most of our own posts carry a direct OSM link).
			return `coords:${link.coordinates.latitude.toFixed(2)}:${link.coordinates.longitude.toFixed(2)}`;
		case 'mention':
			// Exact text match only: two different 📍 phrases are never assumed
			// to be the same place (that's exactly the ambiguity a soft match
			// can't resolve without a lookup, which grouping doesn't do).
			return `mention:${link.text.toLowerCase()}`;
	}
}

export interface PlaceGroup {
	key: string;
	link: DetectedPlaceLink;
	posts: PlacePost[];
}

/** Group posts by place (dedup by status id first, a boost can repeat a post). */
export function groupPlacePosts(posts: readonly PlacePost[]): PlaceGroup[] {
	const seenStatusIds = new Set<string>();
	const groups = new Map<string, PlaceGroup>();
	for (const post of posts) {
		if (seenStatusIds.has(post.status.id)) continue;
		seenStatusIds.add(post.status.id);
		const key = placeLinkKey(post.link);
		const existing = groups.get(key);
		if (existing) existing.posts.push(post);
		else groups.set(key, { key, link: post.link, posts: [post] });
	}
	return [...groups.values()];
}
