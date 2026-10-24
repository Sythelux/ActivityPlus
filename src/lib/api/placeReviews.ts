/**
 * The place-review format (issue #67 §3 "Review format"), parsed from plain
 * post text so it reads fine in every fediverse app, not just Activity+.
 *
 * Mid-2013 Local reviews were a single 1-5 star rating (Zagat's 0-3 aspect
 * scale was dropped in July 2013; `Ref/the old network Local - mid-2013/`,
 * `Scripts/.out/specs/local-mid2013-*`), so a review is one number of stars.
 *
 * **Wording = BookWyrm's** (decision 2026-10-24, #67/#75): the popup writes
 * `Review of "Curry 36" (3 stars): Classic currywurst, quick queue`, the
 * exact shape BookWyrm federates its reviews in (`Ref/bookwyrm`,
 * `templates/snippets/generated_status/review_pure_name.html`), so our posts
 * read like BookWyrm posts everywhere. What makes a post a *place* review is
 * the `#PlaceReview` tag (checked by the caller, `placesFeed.ts`), never the
 * wording, a BookWyrm book review has the same first line.
 *
 * Accepted rating shapes, most to least ours:
 *
 * - **BookWyrm wording**: `Review of "…" (4 stars)` / `rated …: 4 stars`.
 * - **`N/5` at the end of a line**: `Classic currywurst, quick queue 4/5`
 *   the format the popup wrote before. End-of-line only, so an address like
 *   `Hauptstraße 12/5` mid-sentence never reads as a rating.
 * - **Star runs**: `★★★★☆`, what people already write elsewhere.
 * - **Legacy dots**: `Food ●●● · Decor ●●○` (the earlier 0-3 Zagat format
 *   this client briefly wrote), averaged and scaled onto 5.
 *
 * The place page shows the average once there are enough reviews to mean
 * anything; the old network waited for 10, fediverse numbers are much smaller, so
 * `MIN_REVIEWS_FOR_SCORE` is 3.
 */

import { osmObjectUrl, type OsmType } from './geolinks';

export const PLACE_REVIEW_TAG = 'PlaceReview';

/** the old network waited for 10 reviews before showing a score; fediverse volume is far lower. */
export const MIN_REVIEWS_FOR_SCORE = 3;

export const MAX_STARS = 5;

/** A parsed review: stars on the 0-5 scale (legacy formats may be fractional). */
export type PlaceRating = number;

const REVIEW_OF_RE = /Review of "[^"\n]*" \((\d(?:[.,]\d+)?) stars?\)/i;
const RATED_RE = /\brated\b[^\n]*?:\s*(\d(?:[.,]\d+)?) stars?\b/i;
const SLASH_FIVE_RE = /(?:^|\s)([0-5](?:[.,]\d)?)\s?\/\s?5[.!]?\s*$/m;
const STAR_RE = /([★☆]{2,5})/u;
const DOT_ASPECT_RE = /\p{L}[\p{L}\s]*?\s+([●○]{1,5})/gu;

function clampStars(n: number): number {
	return Math.max(0, Math.min(MAX_STARS, n));
}

function parseWording(text: string): PlaceRating | null {
	const match = text.match(REVIEW_OF_RE) ?? text.match(RATED_RE);
	return match ? clampStars(Number(match[1]!.replace(',', '.'))) : null;
}

function parseSlashFive(text: string): PlaceRating | null {
	const match = text.match(SLASH_FIVE_RE);
	return match ? clampStars(Number(match[1]!.replace(',', '.'))) : null;
}

function parseStarRun(text: string): PlaceRating | null {
	const match = text.match(STAR_RE);
	if (!match) return null;
	const run = [...match[1]!];
	return (run.filter((c) => c === '★').length / run.length) * MAX_STARS;
}

function parseLegacyDots(text: string): PlaceRating | null {
	const scores = [...text.matchAll(DOT_ASPECT_RE)].map((m) => [...m[1]!].filter((c) => c === '●').length);
	if (scores.length === 0) return null;
	return (scores.reduce((sum, s) => sum + s, 0) / scores.length / 3) * MAX_STARS;
}

/** Parse a status's plain text for a rating; `null` when it's a plain 📍 share, not a review. */
export function parsePlaceReview(text: string): PlaceRating | null {
	return parseWording(text) ?? parseSlashFive(text) ?? parseStarRun(text) ?? parseLegacyDots(text);
}

/**
 * The popup's hover/picked label per star (mid-2013 footage shows the
 * "Rate it" prompt and labels like "Not good" / "Loved it"; values are i18n
 * tag keys, index = stars, 0 = nothing picked yet).
 */
export const STAR_LABELS = [
	'places_review_rate_it',
	'places_review_star_1',
	'places_review_star_2',
	'places_review_star_3',
	'places_review_star_4',
	'places_review_star_5'
] as const;

export interface ReviewedPlace {
	osmType: OsmType;
	osmId: string;
	name: string;
	/** City / town / village, for the short `📍 Name, City` line. */
	locality: string | null;
}

/** `📍 Curry 36, Berlin`, name and locality only; the OSM link carries the exact place. */
export function placePinLine(place: { name: string; locality: string | null }): string {
	return place.locality && place.locality !== place.name ? `📍 ${place.name}, ${place.locality}` : `📍 ${place.name}`;
}

/**
 * The post a review publishes, in BookWyrm's wording (decision 2026-10-24):
 * the first line of the reader's text becomes the review title, the rest
 * follows; then the pin line + OSM link (so `detectPlaceLink` ties it to the
 * place) and `#PlaceReview`, which is what marks it as a place review.
 *
 *     Review of "Curry 36" (3 stars): Classic currywurst, quick queue
 *     Fries were soggy though.
 *
 *     📍 Curry 36, Berlin
 *     https://www.openstreetmap.org/node/30022140
 *
 *     #PlaceReview
 *
 * Without any text it is BookWyrm's rating-only shape: `rated Curry 36: 5 stars`.
 */
export function buildPlaceReviewText(place: ReviewedPlace, stars: number, body: string): string {
	const [title = '', ...rest] = body.trim().split('\n');
	const unit = stars === 1 ? 'star' : 'stars';
	const head = title.trim()
		? [`Review of "${place.name}" (${stars} ${unit}): ${title.trim()}`, ...rest].join('\n').trimEnd()
		: `rated ${place.name}: ${stars} ${unit}`;
	const pin = `${placePinLine(place)}\n${osmObjectUrl({ osmType: place.osmType, osmId: place.osmId })}`;
	return [head, pin, `#${PLACE_REVIEW_TAG}`].join('\n\n');
}

export interface PlaceScore {
	/** Average stars, one decimal. */
	average: number;
	reviewCount: number;
	/** Reviews per whole-star bucket, index 0 = 1 star … 4 = 5 stars. */
	histogram: [number, number, number, number, number];
}

export type ReviewDisplayState = 'none' | 'few' | 'scored';

/** Whether there are enough reviews to show a meaningful average yet. */
export function reviewDisplayState(reviewCount: number): ReviewDisplayState {
	if (reviewCount === 0) return 'none';
	return reviewCount >= MIN_REVIEWS_FOR_SCORE ? 'scored' : 'few';
}

/** Average + histogram over every rating of a place; `null` with no ratings (only plain 📍 shares). */
export function aggregatePlaceScore(ratings: readonly PlaceRating[]): PlaceScore | null {
	if (ratings.length === 0) return null;
	const histogram: PlaceScore['histogram'] = [0, 0, 0, 0, 0];
	for (const r of ratings) histogram[Math.min(4, Math.max(0, Math.round(r) - 1))]!++;
	const average = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
	return { average: Math.round(average * 10) / 10, reviewCount: ratings.length, histogram };
}
