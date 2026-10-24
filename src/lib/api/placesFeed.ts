/**
 * Collecting place-tagged posts from timelines (issue #67 §3 "Places page"
 * "Sources for the posts"). Mirrors `eventsFeed.ts`'s shape: scan a status
 * list, keep the ones with a detected place link, optionally parse a review
 * out of them. `#PlaceReview` tag-timeline scanning covers source #1 from
 * the doc; tags.pub (#2) and full-text search (#3) are deferred, both need
 * their own opt-in wiring (tags.pub: #54; search: server-dependent).
 */
import type { Entity } from 'megalodon';
import { getHomeTimeline, getAccountStatuses, getDirectConversationStatuses } from './index';
import { getTagTimeline } from './discovery';
import { detectPlaceLink, type DetectedPlaceLink } from './geolinks';
import { parsePlaceReview, type PlaceRating, PLACE_REVIEW_TAG } from './placeReviews';

export interface PlacePost {
	status: Entity.Status;
	link: DetectedPlaceLink;
	/** Stars 0-5 when the post is a review, `null` for a plain 📍 share. */
	review: PlaceRating | null;
}

/** Plain-text content for parsing: strips tags so `4/5`, `★★★★☆` etc. match regardless of surrounding markup. */
function plainText(html: string): string {
	return html.replace(/<[^>]+>/g, ' ');
}

function toPlacePost(status: Entity.Status): PlacePost | null {
	const target = status.reblog ?? status;
	const link = detectPlaceLink(target.content);
	if (!link) return null;
	// Only a #PlaceReview post is a place review: the wording alone is
	// BookWyrm's and also appears on book reviews (#75).
	const tagged =
		target.tags.some((t) => t.name.toLowerCase() === PLACE_REVIEW_TAG.toLowerCase()) ||
		new RegExp(`#${PLACE_REVIEW_TAG}\\b`, 'i').test(plainText(target.content));
	return { status, link, review: tagged ? parsePlaceReview(plainText(target.content)) : null };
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

/**
 * The Following tab: a handful of home-timeline pages (places shared /
 * reviewed by people you follow) plus your recent direct conversations, so
 * a review someone sent *to you* privately shows up too (the old network's circles tab
 * held reviews shared with you, not only public ones). Deduped by id.
 */
export async function scanHomeTimelineForPlaces(pagesToScan = 3): Promise<PlacePost[]> {
	let all: Entity.Status[] = await getDirectConversationStatuses().catch(() => []);
	let maxId: string | undefined;
	for (let i = 0; i < pagesToScan; i++) {
		const page = await getHomeTimeline(maxId ? { max_id: maxId } : {});
		if (page.length === 0) break;
		all = all.concat(page);
		maxId = page[page.length - 1]?.id;
	}
	const seen = new Set<string>();
	return collect(all.filter((s) => !seen.has(s.id) && seen.add(s.id)));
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

/**
 * A name to show for a group before its place is resolved: the text of the
 * first post's `📍` line (name part before the first comma), else the
 * coordinates' label, else the bare mention text.
 */
export function placeGroupLabel(group: PlaceGroup): string | null {
	if (group.link.kind === 'coordinates' && group.link.label) return group.link.label;
	if (group.link.kind === 'mention') return group.link.text;
	for (const { status } of group.posts) {
		const lines = (status.reblog ?? status).content
			.replace(/<br\s*\/?>|<\/p>/gi, '\n')
			.replace(/<[^>]+>/g, '')
			.split('\n');
		const pin = lines.find((l) => l.trim().startsWith('📍'));
		if (pin) return pin.trim().slice('📍'.length).split(',')[0]!.trim() || null;
	}
	return null;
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
