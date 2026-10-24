// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import { placeCategory, distanceKm } from './categories';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testPlaceCategory(): void {
	assert(placeCategory('amenity', 'fast_food') === 'food', 'Curry 36 is food');
	assert(placeCategory('building', 'gate') === 'culture', 'Brandenburg Gate is culture');
	assert(placeCategory('tourism', 'museum') === 'culture', 'museum');
	assert(placeCategory('leisure', 'park') === 'outdoors', 'park');
	assert(placeCategory('leisure', 'sports_centre') === 'sports', 'climbing gym');
	assert(placeCategory('shop', 'books') === 'shopping', 'shop');
	assert(placeCategory(null, null) === 'other', 'unknown -> other');
}

export function testDistanceKm(): void {
	const berlin = { latitude: 52.5163, longitude: 13.3777 };
	const leipzig = { latitude: 51.3518, longitude: 12.3954 };
	const d = distanceKm(berlin, leipzig);
	assert(d > 140 && d < 160, `Berlin-Leipzig ~150 km, got ${d}`);
}
