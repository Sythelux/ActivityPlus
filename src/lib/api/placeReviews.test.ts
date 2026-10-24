// Manual harness (vitest not yet wired). Naming matches events.test.ts.
import {
	parsePlaceReview,
	aggregatePlaceScore,
	reviewDisplayState,
	buildPlaceReviewText,
	placePinLine,
	MIN_REVIEWS_FOR_SCORE
} from './placeReviews';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testParseSlashFive(): void {
	assert(parsePlaceReview('Classic currywurst, quick queue 3/5') === 3, 'N/5 at line end is the rating');
	assert(parsePlaceReview('Lovely 4.5/5\n\n📍 Somewhere') === 4.5, 'decimal rating on its own line');
	assert(parsePlaceReview('Nice 4,5 / 5!') === 4.5, 'comma decimal, spaces, trailing bang');
	assert(parsePlaceReview('Meet at Hauptstraße 12/5 tomorrow') === null, 'mid-line N/5 is not a rating');
	assert(parsePlaceReview('Way too good 9/5') === null, 'out-of-range digit is not a rating');
}

export function testParseStarRun(): void {
	assert(parsePlaceReview('Giraffe Coffee Bar, great place ★★★★☆') === 4, '4 of 5 stars');
	assert(parsePlaceReview('★★☆') === (2 / 3) * 5, 'shorter runs scale onto 5');
}

export function testParseLegacyDots(): void {
	const stars = parsePlaceReview('Food ●●● · Decor ●●○ · Service ●○○');
	assert(stars !== null && Math.abs(stars - (2 / 3) * 5) < 1e-9, `legacy 0-3 dots average onto 5, got ${stars}`);
}

export function testParsePlaceReviewNoReview(): void {
	assert(parsePlaceReview('📍 Curry 36, Berlin https://www.openstreetmap.org/node/30022140') === null, 'plain share has no rating');
}

export function testAggregatePlaceScore(): void {
	assert(aggregatePlaceScore([]) === null, 'no ratings -> null');
	const score = aggregatePlaceScore([5, 3, 4]);
	assert(score?.average === 4 && score.reviewCount === 3, `expected 4.0 over 3, got ${JSON.stringify(score)}`);
	assert(JSON.stringify(score?.histogram) === JSON.stringify([0, 0, 1, 1, 1]), `histogram buckets 3/4/5, got ${score?.histogram}`);
	assert(aggregatePlaceScore([4, 5])?.average === 4.5, 'one decimal average');
}

export function testReviewDisplayState(): void {
	assert(reviewDisplayState(0) === 'none', '0 reviews is none');
	assert(reviewDisplayState(1) === 'few', '1 review is few');
	assert(reviewDisplayState(MIN_REVIEWS_FOR_SCORE - 1) === 'few', 'just under the threshold is still few');
	assert(reviewDisplayState(MIN_REVIEWS_FOR_SCORE) === 'scored', 'at the threshold is scored');
}

export function testPlacePinLine(): void {
	assert(placePinLine({ name: 'Curry 36', locality: 'Berlin' }) === '📍 Curry 36, Berlin', 'name + locality');
	assert(placePinLine({ name: 'Curry 36', locality: null }) === '📍 Curry 36', 'name only without locality');
	assert(placePinLine({ name: 'Berlin', locality: 'Berlin' }) === '📍 Berlin', 'no repeated city');
}

export function testParseBookWyrmWording(): void {
	assert(parsePlaceReview('Review of "Curry 36" (3 stars): Classic currywurst') === 3, 'Review of … (N stars)');
	assert(parsePlaceReview('Review of "Dune" (4.5 stars): Spice') === 4.5, 'half stars');
	assert(parsePlaceReview('Review of "Corner Café" (1 star): Cold coffee') === 1, 'singular star');
	assert(parsePlaceReview('rated Curry 36: 5 stars') === 5, 'rating-only wording');
}

export function testBuildPlaceReviewText(): void {
	const place = { osmType: 'node' as const, osmId: '30022140', name: 'Curry 36', locality: 'Berlin' };
	const text = buildPlaceReviewText(place, 3, ' Classic currywurst, quick queue\nFries were soggy though. ');
	const expected =
		'Review of "Curry 36" (3 stars): Classic currywurst, quick queue\nFries were soggy though.\n\n' +
		'📍 Curry 36, Berlin\nhttps://www.openstreetmap.org/node/30022140\n\n#PlaceReview';
	assert(text === expected, `unexpected review text: ${JSON.stringify(text)}`);
	assert(parsePlaceReview(text) === 3, 'round-trips through the parser');

	const bare = buildPlaceReviewText(place, 1, '');
	assert(bare.startsWith('rated Curry 36: 1 star\n\n📍 Curry 36, Berlin'), `no text -> rating-only wording, got ${JSON.stringify(bare)}`);
	assert(parsePlaceReview(bare) === 1, 'rating-only round-trips');
}
