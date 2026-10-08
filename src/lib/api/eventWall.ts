/**
 * Event wall data collection (issue #63, Track A, data only, no UI yet).
 * the old network's "Party Mode" shared photo collection, rebuilt client-side from public
 * posts (no crawler, no backend): per the research doc, two sources
 *
 * 1. **Replies** to the event status (`getStatusContext`'s `descendants`).
 * 2. The event's **hashtags**, through the home server's tag timeline
 *    (`getTagTimeline`, same helper the hashtag-bandage carousel uses).
 *
 * The doc also lists "posts that link the event URL" as a third source; that
 * needs a full-text/URL search API this app does not have a facade for, so it
 * is deliberately **not implemented** here rather than faked, see
 * `docs/research/events-rendering.md` §3.
 *
 * Both sources are best-effort: a failed context fetch or a bad hashtag must
 * not blank the whole wall, so each is caught independently.
 */
import type { Entity } from 'megalodon';
import { getStatusContext } from './index';
import { getTagTimeline } from './discovery';
import type { FediEvent } from './events';

export type WallPostSource = 'reply' | 'hashtag';

export interface WallPost {
	status: Entity.Status;
	source: WallPostSource;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** `startTime − 1 day … endTime + 3 days`, per the research doc. */
const BEFORE_MS = DAY_MS;
const AFTER_MS = 3 * DAY_MS;

export interface WallWindow {
	from: number;
	to: number;
}

/** The wall's time window, or `null` when the event has no usable `startTime` (un-enriched fallback). */
export function wallWindow(event: FediEvent): WallWindow | null {
	if (!event.startTime) return null;
	const start = Date.parse(event.startTime);
	if (Number.isNaN(start)) return null;
	const endParsed = event.endTime ? Date.parse(event.endTime) : NaN;
	const end = Number.isNaN(endParsed) ? start : endParsed;
	return { from: start - BEFORE_MS, to: end + AFTER_MS };
}

function withinWindow(status: Entity.Status, window: WallWindow): boolean {
	const created = Date.parse(status.created_at);
	return !Number.isNaN(created) && created >= window.from && created <= window.to;
}

/**
 * Safety filters from the research doc: only public posts ever make the
 * wall (never unlisted/followers-only/direct), and muted/blocked accounts are
 * excluded (the per-post "Hide from wall" local override is a UI concern,
 * not data collection).
 */
function isWallEligible(status: Entity.Status, mutedAccountIds: ReadonlySet<string>): boolean {
	return status.visibility === 'public' && !mutedAccountIds.has(status.account.id);
}

/**
 * Collect the event wall's raw posts: replies to `statusId` plus the event's
 * hashtag timelines, deduped by status id, filtered to public/non-muted and
 * (when the event has a date) the `startTime−1d … endTime+3d` window.
 */
export async function collectEventWall(
	statusId: string,
	event: FediEvent,
	tags: readonly string[] = [],
	mutedAccountIds: ReadonlySet<string> = new Set()
): Promise<WallPost[]> {
	const window = wallWindow(event);
	const seen = new Set<string>([statusId]);
	const posts: WallPost[] = [];

	const accept = (status: Entity.Status, source: WallPostSource) => {
		if (seen.has(status.id)) return;
		if (!isWallEligible(status, mutedAccountIds)) return;
		if (window && !withinWindow(status, window)) return;
		seen.add(status.id);
		posts.push({ status, source });
	};

	try {
		const context = await getStatusContext(statusId);
		for (const reply of context.descendants) accept(reply, 'reply');
	} catch {
		// Replies are optional: an unreachable thread must not blank the wall.
	}

	for (const tag of tags) {
		try {
			const tagged = await getTagTimeline(tag, 40);
			for (const post of tagged) accept(post, 'hashtag');
		} catch {
			// One bad tag must not blank the rest.
		}
	}

	return posts;
}

function engagement(status: Entity.Status): number {
	return (status.favourites_count ?? 0) + (status.reblogs_count ?? 0);
}

export interface WallDay {
	/** `YYYY-MM-DD` (UTC calendar day of `created_at`), or `'unknown'` for an unparseable date. */
	day: string;
	posts: WallPost[];
}

/** Day-by-day buckets (research doc: "grouped day by day"), each sorted by favourites + boosts. */
export function groupWallByDay(posts: readonly WallPost[]): WallDay[] {
	const byDay = new Map<string, WallPost[]>();
	for (const post of posts) {
		const created = new Date(post.status.created_at);
		const key = Number.isNaN(created.getTime()) ? 'unknown' : created.toISOString().slice(0, 10);
		const bucket = byDay.get(key);
		if (bucket) bucket.push(post);
		else byDay.set(key, [post]);
	}
	return [...byDay.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([day, dayPosts]) => ({
			day,
			posts: [...dayPosts].sort((a, b) => engagement(b.status) - engagement(a.status))
		}));
}

/** The *Photos* view: image attachments only, same ordering as the wall. */
export function wallPhotosOnly(posts: readonly WallPost[]): WallPost[] {
	return posts.filter((p) => p.status.media_attachments.some((m) => m.type === 'image'));
}
