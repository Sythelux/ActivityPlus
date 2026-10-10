// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import {
	parsePlaceReview,
	formatReviewLine,
	aggregatePlaceScore,
	aggregateAspectBreakdown,
	reviewDisplayState,
	MIN_REVIEWS_FOR_SCORE
} from './placeReviews';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testParseDotAspects(): void {
	const aspects = parsePlaceReview('Loved it! Food ●●● · Decor ●●○ · Service ●●○ #PlaceReview #cafe');
	assert(aspects !== null, 'must parse the dot format');
	assert(aspects!.length === 3, `expected 3 aspects, got ${aspects?.length}`);
	assert(aspects![0]!.label === 'Food' && aspects![0]!.score === 3, `Food expected 3, got ${JSON.stringify(aspects![0])}`);
	assert(aspects![1]!.label === 'Decor' && aspects![1]!.score === 2, `Decor expected 2, got ${JSON.stringify(aspects![1])}`);
	assert(aspects![2]!.label === 'Service' && aspects![2]!.score === 2, `Service expected 2, got ${JSON.stringify(aspects![2])}`);
}

export function testParseStarFallback(): void {
	const aspects = parsePlaceReview('Giraffe Coffee Bar, great place ★★★★☆');
	assert(aspects !== null && aspects.length === 1, 'must parse a single Overall aspect from stars');
	assert(aspects![0]!.label === 'Overall', 'star fallback aspect is labelled Overall');
	// 4/5 stars -> round(4/5*3) = round(2.4) = 2
	assert(aspects![0]!.score === 2, `expected score 2 for 4/5 stars, got ${aspects![0]!.score}`);
}

export function testParsePlaceReviewNoReview(): void {
	assert(parsePlaceReview('📍 Thomaskirche, Leipzig\nhttps://www.openstreetmap.org/way/41803555') === null, 'a plain share with no review is null');
}

export function testFormatReviewLine(): void {
	const line = formatReviewLine([
		{ label: 'Food', score: 3 },
		{ label: 'Decor', score: 2 },
		{ label: 'Service', score: 0 }
	]);
	assert(line === 'Food ●●● · Decor ●●○ · Service ○○○', `unexpected formatting: ${line}`);
	// Round-trips through the parser.
	const reparsed = parsePlaceReview(line);
	assert(reparsed?.length === 3 && reparsed[0]!.score === 3 && reparsed[2]!.score === 0, 'format → parse round-trips');
}

export function testFormatReviewLineClamps(): void {
	const line = formatReviewLine([{ label: 'Food', score: 9 }]);
	assert(line === 'Food ●●●', `score must clamp to 3, got: ${line}`);
}

export function testAggregatePlaceScore(): void {
	const reviews = [
		[{ label: 'Food', score: 3 }, { label: 'Decor', score: 3 }],
		[{ label: 'Food', score: 2 }, { label: 'Decor', score: 2 }],
		[{ label: 'Overall', score: 1 }]
	];
	const result = aggregatePlaceScore(reviews);
	// average of [3,3,2,2,1] = 11/5 = 2.2 -> *10 = 22
	assert(result !== null && result.score === 22 && result.reviewCount === 3, `unexpected aggregate: ${JSON.stringify(result)}`);
	assert(aggregatePlaceScore([]) === null, 'no reviews -> null');
}

export function testAggregateAspectBreakdown(): void {
	const reviews = [
		[{ label: 'Food', score: 3 }, { label: 'Decor', score: 2 }],
		[{ label: 'food', score: 2 }, { label: 'Decor', score: 3 }] // different casing, must merge with "Food"
	];
	const breakdown = aggregateAspectBreakdown(reviews);
	assert(breakdown.length === 2, `expected 2 aspects, got ${breakdown.length}`);
	const food = breakdown.find((a) => a.label.toLowerCase() === 'food');
	const decor = breakdown.find((a) => a.label.toLowerCase() === 'decor');
	// Food: (3+2)/2 = 2.5 -> *10 = 25
	assert(food?.score === 25, `expected Food 25, got ${JSON.stringify(food)}`);
	assert(food?.label === 'Food', 'keeps the first-seen casing');
	// Decor: (2+3)/2 = 2.5 -> *10 = 25
	assert(decor?.score === 25, `expected Decor 25, got ${JSON.stringify(decor)}`);

	assert(aggregateAspectBreakdown([]).length === 0, 'no reviews -> empty breakdown');
	// Reviews with no shared aspect vocabulary still each contribute their own column.
	const noShared = aggregateAspectBreakdown([[{ label: 'Overall', score: 2 }], [{ label: 'Overall', score: 1 }]]);
	assert(noShared.length === 1 && noShared[0]!.label === 'Overall', 'same-label reviews still merge into one column');
}

export function testReviewDisplayState(): void {
	assert(reviewDisplayState(0) === 'none', '0 reviews is none');
	assert(reviewDisplayState(1) === 'few', '1 review is few');
	assert(reviewDisplayState(MIN_REVIEWS_FOR_SCORE - 1) === 'few', 'just under the threshold is still few');
	assert(reviewDisplayState(MIN_REVIEWS_FOR_SCORE) === 'scored', 'at the threshold is scored');
	assert(reviewDisplayState(MIN_REVIEWS_FOR_SCORE + 5) === 'scored', 'well past the threshold is scored');
}
