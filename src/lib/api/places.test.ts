// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import { buildPlaceShareText, formatPostalAddress } from './places';
import type { PlaceSearchResult } from './places';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testBuildPlaceShareText(): void {
	const result: PlaceSearchResult = {
		osmType: 'way',
		osmId: '41803555',
		name: 'Thomaskirche',
		displayName: 'Thomaskirche, 18, Thomaskirchhof, Zentrum, Mitte, Leipzig, Sachsen, 04109, Deutschland',
		latitude: 51.3393315,
		longitude: 12.3725965,
		category: 'building',
		type: 'church',
		locality: 'Leipzig'
	};
	const text = buildPlaceShareText(result);
	assert(
		text === '📍 Thomaskirche, Leipzig\nhttps://www.openstreetmap.org/way/41803555',
		`unexpected share text: ${text}`
	);
}

export function testBuildPlaceShareTextNoAddress(): void {
	const result: PlaceSearchResult = {
		osmType: 'node',
		osmId: '1',
		name: 'Somewhere',
		displayName: 'Somewhere',
		latitude: 0,
		longitude: 0,
		category: null,
		type: null,
		locality: null
	};
	const text = buildPlaceShareText(result);
	assert(text === '📍 Somewhere\nhttps://www.openstreetmap.org/node/1', `unexpected share text: ${text}`);
}

export function testFormatPostalAddress(): void {
	const curry = { house_number: '36', road: 'Mehringdamm', suburb: 'Kreuzberg', city: 'Berlin', postcode: '10961', country_code: 'de' };
	assert(formatPostalAddress(curry) === 'Mehringdamm 36, 10961 Berlin', `German order, got ${formatPostalAddress(curry)}`);
	const denver = { house_number: '303', road: '16th Street Mall', city: 'Denver', postcode: '80202', 'ISO3166-2-lvl4': 'US-CO', country_code: 'us' };
	assert(formatPostalAddress(denver) === '303 16th Street Mall, Denver, CO 80202', `US order, got ${formatPostalAddress(denver)}`);
	assert(formatPostalAddress({ city: 'Berlin', country_code: 'de' }) === null, 'no road -> null (fallback)');
	assert(formatPostalAddress({ road: 'Pariser Platz', city: 'Berlin', country_code: 'de' }) === 'Pariser Platz, Berlin', 'no number, no postcode');
}
