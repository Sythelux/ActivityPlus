/**
 * The Local landing's category rows (2014 landing: "Pizza … View all" rows under
 * the recommendations). OSM `category`/`type` (Nominatim) → a few broad
 * rows; anything unmapped lands in "other" rather than being dropped.
 */

export type PlaceCategory = 'food' | 'culture' | 'outdoors' | 'sports' | 'shopping' | 'other';

export const CATEGORY_ORDER: readonly PlaceCategory[] = ['food', 'culture', 'outdoors', 'sports', 'shopping', 'other'];

const FOOD = new Set(['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'biergarten', 'ice_cream', 'food_court', 'bakery']);
const CULTURE_AMENITY = new Set(['theatre', 'cinema', 'arts_centre', 'library', 'place_of_worship', 'planetarium']);
const OUTDOORS_LEISURE = new Set(['park', 'garden', 'nature_reserve', 'beach_resort', 'playground', 'dog_park']);
const SPORTS_LEISURE = new Set(['sports_centre', 'fitness_centre', 'stadium', 'swimming_pool', 'pitch', 'ice_rink', 'climbing', 'bowling_alley']);

export function placeCategory(category: string | null, type: string | null): PlaceCategory {
	const c = category ?? '';
	const t = type ?? '';
	if ((c === 'amenity' || c === 'shop') && FOOD.has(t)) return 'food';
	if (c === 'tourism' || c === 'historic' || (c === 'amenity' && CULTURE_AMENITY.has(t)) || (c === 'building' && t === 'gate')) return 'culture';
	if (c === 'natural' || (c === 'leisure' && OUTDOORS_LEISURE.has(t))) return 'outdoors';
	if (c === 'sport' || (c === 'leisure' && SPORTS_LEISURE.has(t))) return 'sports';
	if (c === 'shop') return 'shopping';
	return 'other';
}

/** Great-circle distance in km (haversine). */
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
	const rad = Math.PI / 180;
	const dLat = (b.latitude - a.latitude) * rad;
	const dLon = (b.longitude - a.longitude) * rad;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(h));
}
