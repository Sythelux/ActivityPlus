// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import { buildPlaceShareText } from './places';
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
		type: 'church'
	};
	const text = buildPlaceShareText(result);
	assert(
		text === '📍 Thomaskirche, 18, Thomaskirchhof, Zentrum, Mitte, Leipzig, Sachsen, 04109, Deutschland\nhttps://www.openstreetmap.org/way/41803555',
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
		type: null
	};
	const text = buildPlaceShareText(result);
	assert(text === '📍 Somewhere\nhttps://www.openstreetmap.org/node/1', `unexpected share text: ${text}`);
}
