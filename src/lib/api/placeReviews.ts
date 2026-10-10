/**
 * The Zagat-style review format (issue #67 §3 "Review format"), parsed from
 * plain post text so it reads fine in every fediverse app, not just
 * Activity+. Two accepted shapes, confirmed against the frame-verified
 * review-writing UI (`Scripts/.out/specs/local-review-your-favorite-places/`):
 *
 * - **Our own format**: `Food ●●● · Decor ●●○ · Service ●●○`, aspects
 *   scored 0-3, exactly as Zagat did.
 * - **Plain stars**: `★★★★☆` (or any run of 1-5 ★/☆), what people already
 *   write elsewhere; mapped onto a single "Overall" aspect, 0-5 scaled to
 *   0-3.
 *
 * The place page's score card is the average of every aspect across every
 * review for that place, × 10, out of 30 (the old network's scale), but only shown once
 * there are enough reviews to mean anything; the old network waited for 10, fediverse
 * numbers are much smaller, so `MIN_REVIEWS_FOR_SCORE` is 3.
 */

export const PLACE_REVIEW_TAG = 'PlaceReview';

/** the old network waited for 10 reviews before showing a score; fediverse volume is far lower. */
export const MIN_REVIEWS_FOR_SCORE = 3;

export interface ReviewAspect {
	label: string;
	/** 0-3. */
	score: number;
}

const FILLED_DOT = '●';
const EMPTY_DOT = '○';
const DOT_ASPECT_RE = /([\p{L}][\p{L}\s]*?)\s+([●○]{1,5})/gu;

function scoreFromDots(dots: string): number {
	return [...dots].filter((c) => c === FILLED_DOT).length;
}

/** `Food ●●● · Decor ●●○ · Service ●●○` → one aspect per label, in order, 0-3 each. */
function parseDotAspects(text: string): ReviewAspect[] {
	const aspects: ReviewAspect[] = [];
	for (const match of text.matchAll(DOT_ASPECT_RE)) {
		const label = match[1]!.trim();
		if (!label) continue;
		aspects.push({ label, score: scoreFromDots(match[2]!) });
	}
	return aspects;
}

const STAR_RE = /([★☆]{2,5})/u;

/** `★★★★☆` → a single "Overall" aspect, 0-5 stars scaled onto the 0-3 scale. */
function parseStarAspect(text: string): ReviewAspect[] {
	const match = text.match(STAR_RE);
	if (!match) return [];
	const filled = [...match[1]!].filter((c) => c === '★').length;
	const total = match[1]!.length;
	const score = Math.round((filled / total) * 3);
	return [{ label: 'Overall', score }];
}

/**
 * Parse a status's plain text for a place review. Tries the dot format
 * first (it's unambiguous and ours), falls back to a star rating. `null`
 * when neither shape is present, a plain 📍 share with no review.
 */
export function parsePlaceReview(text: string): ReviewAspect[] | null {
	const dots = parseDotAspects(text);
	if (dots.length > 0) return dots;
	const stars = parseStarAspect(text);
	return stars.length > 0 ? stars : null;
}

/** Build the plain-text review line for the composer: `Food ●●● · Decor ●●○`. */
export function formatReviewLine(aspects: readonly ReviewAspect[]): string {
	return aspects
		.map(({ label, score }) => {
			const clamped = Math.max(0, Math.min(3, Math.round(score)));
			const dots = FILLED_DOT.repeat(clamped) + EMPTY_DOT.repeat(3 - clamped);
			return `${label} ${dots}`;
		})
		.join(' · ');
}

export interface PlaceScore {
	/** Average × 10, rounded, out of 30. */
	score: number;
	reviewCount: number;
}

export type ReviewDisplayState = 'none' | 'few' | 'scored';

/** Whether there are enough reviews to show a meaningful average yet. */
export function reviewDisplayState(reviewCount: number): ReviewDisplayState {
	if (reviewCount === 0) return 'none';
	return reviewCount >= MIN_REVIEWS_FOR_SCORE ? 'scored' : 'few';
}

/**
 * Aggregate every aspect score across every review of a place into one
 * 0-30 score. `null` when there are no scored reviews at all (a place with
 * only plain 📍 shares, no reviews).
 */
export function aggregatePlaceScore(reviews: readonly ReviewAspect[][]): PlaceScore | null {
	const allScores = reviews.flat().map((a) => a.score);
	if (allScores.length === 0) return null;
	const average = allScores.reduce((sum, s) => sum + s, 0) / allScores.length;
	return { score: Math.round(average * 10), reviewCount: reviews.length };
}

export interface AspectAverage {
	label: string;
	/** Average × 10, rounded, out of 30, same scale as `PlaceScore.score`. */
	score: number;
}

/**
 * Per-aspect averages (the ZAGAT-style `FOOD/DECOR/SERVICE` column
 * breakdown, frame-confirmed in `Ref/the old network Local - official addendum/`),
 * grouped by label case-insensitively (reviewers don't all capitalise the
 * same way) but displayed with the first-seen casing. `[]` when reviews
 * don't share a common aspect vocabulary (e.g. all star-rating "Overall"
 * from different places) or there are none, the caller falls back to the
 * single overall score from `aggregatePlaceScore` in that case, matching the
 * confirmed "plain SCORE badge" variant for places without a full breakdown.
 */
export function aggregateAspectBreakdown(reviews: readonly ReviewAspect[][]): AspectAverage[] {
	const byKey = new Map<string, { label: string; scores: number[] }>();
	for (const aspects of reviews) {
		for (const { label, score } of aspects) {
			const key = label.toLowerCase();
			const entry = byKey.get(key);
			if (entry) entry.scores.push(score);
			else byKey.set(key, { label, scores: [score] });
		}
	}
	return [...byKey.values()].map(({ label, scores }) => ({
		label,
		score: Math.round((scores.reduce((sum, s) => sum + s, 0) / scores.length) * 10)
	}));
}
