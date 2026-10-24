// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import {
	parseMapLinkCoordinates,
	parseOsmUrl,
	osmObjectUrl,
	placesPubUrl,
	detectPlaceLink,
	decodeGe0
} from './geolinks';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function approx(a: number, b: number, eps = 1e-4): boolean {
	return Math.abs(a - b) < eps;
}

export function testParseGeoUri(): void {
	const c = parseMapLinkCoordinates('geo:51.3393,12.3726');
	assert(c !== null && approx(c.latitude, 51.3393) && approx(c.longitude, 12.3726), 'bare geo: URI');
	const withAlt = parseMapLinkCoordinates('geo:51.3393,12.3726,10;u=35');
	assert(withAlt !== null && approx(withAlt.latitude, 51.3393), 'geo: URI with altitude/uncertainty');
	assert(parseMapLinkCoordinates('geo:not-a-coord') === null, 'garbage geo: URI is null');
}

export function testParseGoogleMaps(): void {
	const atForm = parseMapLinkCoordinates('https://www.google.com/maps/@51.3393,12.3726,17z');
	assert(atForm !== null && approx(atForm.latitude, 51.3393) && approx(atForm.longitude, 12.3726), '@lat,lon,zoom form');

	const placeForm = parseMapLinkCoordinates('https://www.google.com/maps/place/Thomaskirche/@51.3393,12.3726,17z/data=…');
	assert(placeForm !== null && approx(placeForm.latitude, 51.3393), 'place name + @lat,lon form');

	const qForm = parseMapLinkCoordinates('https://maps.google.com/?q=51.3393,12.3726');
	assert(qForm !== null && approx(qForm.latitude, 51.3393), '?q=lat,lon form');

	const llForm = parseMapLinkCoordinates('https://www.google.com/maps?ll=51.3393,12.3726');
	assert(llForm !== null && approx(llForm.latitude, 51.3393), '?ll=lat,lon form');

	const blobForm = parseMapLinkCoordinates('https://www.google.com/maps/place/x/data=!4m5!3m4!1s0x0:0x0!8m2!3d51.3393!4d12.3726');
	assert(blobForm !== null && approx(blobForm.latitude, 51.3393) && approx(blobForm.longitude, 12.3726), '!3d!4d blob form');

	// A place-name query (not coordinates) must not false-positive.
	assert(parseMapLinkCoordinates('https://www.google.com/maps?q=Thomaskirche+Leipzig') === null, 'named query is not coordinates');
}

export function testParseAppleMaps(): void {
	const c = parseMapLinkCoordinates('https://maps.apple.com/?ll=51.3393,12.3726&q=Thomaskirche');
	assert(c !== null && approx(c.latitude, 51.3393), 'Apple Maps ll= form');
}

export function testParseOsmAnd(): void {
	const c = parseMapLinkCoordinates('https://osmand.net/map?lat=51.3393&lon=12.3726');
	assert(c !== null && approx(c.latitude, 51.3393) && approx(c.longitude, 12.3726), 'OsmAnd lat=/lon= form');
}

export function testParseOsmUrl(): void {
	const way = parseOsmUrl('https://www.openstreetmap.org/way/41803555');
	assert(way !== null && way.osmType === 'way' && way.osmId === '41803555', 'way url');
	const node = parseOsmUrl('https://osm.org/node/123');
	assert(node !== null && node.osmType === 'node' && node.osmId === '123', 'short osm.org host');
	assert(parseOsmUrl('https://www.openstreetmap.org/user/someone') === null, 'non node/way/relation path is null');
}

export function testOsmAndPlacesPubUrls(): void {
	const ref = { osmType: 'way' as const, osmId: '41803555' };
	assert(osmObjectUrl(ref) === 'https://www.openstreetmap.org/way/41803555', 'osmObjectUrl');
	assert(placesPubUrl(ref) === 'https://places.pub/way/41803555', 'placesPubUrl');
}

export function testDetectPlaceLink(): void {
	const osmHtml = '<p>Great spot! <a href="https://www.openstreetmap.org/way/41803555">link</a></p>';
	const osm = detectPlaceLink(osmHtml);
	assert(osm?.kind === 'osm' && osm.osmType === 'way' && osm.osmId === '41803555', 'detects an OSM link in content HTML');

	const googleHtml = '<p>Found this place <a href="https://www.google.com/maps/@51.3393,12.3726,17z">map</a></p>';
	const google = detectPlaceLink(googleHtml);
	assert(google?.kind === 'coordinates' && approx(google.coordinates.latitude, 51.3393), 'falls back to coordinates for non-OSM links');

	// OSM link must win over a Google Maps link in the same post.
	const bothHtml = `${osmHtml}${googleHtml}`;
	const both = detectPlaceLink(bothHtml);
	assert(both?.kind === 'osm', 'an OSM link is preferred over a coordinate-only link');

	assert(detectPlaceLink('<p>Just chatting, no location here.</p>') === null, 'no link → null');
}

export function testDetectBarePlaceMention(): void {
	// Synthetic post in the same shape as a real-world example found during
	// development (a bare "📍 <venue>, #<city>" line with no link at all,
	// followed by an unrelated "<br>"-separated line, the line boundary is
	// what proves a following line doesn't leak into the mention text).
	const html =
		'<p>Big news, see you all there!<br />Doors open for the pre-show tonight.<br />' +
		'📍 Example Venue, <a href="https://example.social/tags/SomeCity" class="mention hashtag">#<span>SomeCity</span></a> <br />' +
		'📅 1.-3. November · Free entry, donations welcome</p>';
	const mention = detectPlaceLink(html);
	if (mention?.kind !== 'mention') throw new Error(`expected a mention match, got ${JSON.stringify(mention)}`);
	assert(mention.text === 'Example Venue, #SomeCity', `unexpected mention text: "${mention.text}"`);

	// A link-based match still wins over a bare mention elsewhere in the same post.
	const withLink = `<p><a href="https://www.openstreetmap.org/way/41803555">link</a></p>${html}`;
	assert(detectPlaceLink(withLink)?.kind === 'osm', 'a real link must be preferred over a bare mention');

	assert(detectPlaceLink('<p>📍</p>') === null, 'a bare pin with no following text is not a mention');
}

export function testDecodeGe0(): void {
	// Telegram location share (2026-10-23): "51.351823, 12.395447" next to omaps.app/w4MJRgMgR5.
	const c = decodeGe0('w4MJRgMgR5');
	assert(c !== null && approx(c.latitude, 51.351823, 1e-5) && approx(c.longitude, 12.395447, 1e-5), `ge0 decode, got ${JSON.stringify(c)}`);
	assert(decodeGe0('w') === null, 'zoom char only -> null');
	assert(decodeGe0('w4M!') === null, 'invalid char -> null');
}

export function testOrganicMapsAndOsmViewLinks(): void {
	const omaps = parseMapLinkCoordinates('https://omaps.app/w4MJRgMgR5/Boulderhalle_Leipzig_BLOC_NO_LIMIT');
	assert(omaps !== null && approx(omaps.latitude, 51.3518), 'omaps.app link coordinates');
	assert(parseMapLinkCoordinates('ge0://w4MJRgMgR5/Name') !== null, 'ge0:// scheme');
	const marker = parseMapLinkCoordinates('https://www.openstreetmap.org/?mlat=51.3393&mlon=12.3726#map=17/51.3393/12.3726');
	assert(marker !== null && approx(marker.longitude, 12.3726), 'OSM marker link');
	const view = parseMapLinkCoordinates('https://www.openstreetmap.org/#map=16/51.35182/12.39545');
	assert(view !== null && approx(view.latitude, 51.35182), 'OSM #map= view link');
}

export function testDetectTelegramLocationShare(): void {
	const html =
		'<p>Boulderhalle Leipzig BLOC NO LIMIT<br>Brandenburger Straße, 26, 04347<br>51.351823, 12.395447<br>' +
		'<a href="https://omaps.app/w4MJRgMgR5/Boulderhalle_Leipzig_BLOC_NO_LIMIT">omaps.app/w4MJRgMgR5/Boulderhalle_Leipzig_BLOC_NO_LIMIT</a></p>';
	const link = detectPlaceLink(html);
	assert(
		link?.kind === 'coordinates' && link.label === 'Boulderhalle Leipzig BLOC NO LIMIT' && approx(link.coordinates.latitude, 51.3518),
		`Organic Maps link with its name as label, got ${JSON.stringify(link)}`
	);

	const bare = detectPlaceLink('<p>Boulderhalle Leipzig<br>51.351823, 12.395447</p>');
	assert(
		bare?.kind === 'coordinates' && bare.label === 'Boulderhalle Leipzig' && approx(bare.coordinates.longitude, 12.3954),
		`bare lat,lon line labelled by the first line, got ${JSON.stringify(bare)}`
	);
	assert(detectPlaceLink('<p>Score was 12.5, 3.25 today</p>') === null, 'short decimals are not coordinates');
}
