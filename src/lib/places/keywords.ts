/**
 * "People talk about …" on the Review summary card (mid-2013 place page: a short
 * line of bolded phrases mined from the reviews). Ours is deliberately
 * simple and transparent: word frequency over the review texts, stopwords
 * (EN + DE) and the place's own name removed, a word counts once per
 * review, and only words at least two reviews share are shown.
 */

import { normalizeForSearch } from '../search/liveFilter';

const STOPWORDS = new Set(
	(
		// English
		'a about after again all also am an and any are as at be because been before being but by can could did do does ' +
		'doing down during each few for from further had has have having he her here hers him his how i if in into is it ' +
		'its just me more most my no nor not now of off on once only or other our out over own really same she should so ' +
		'some such than that the their them then there these they this those through to too under until up very was we ' +
		'were what when where which while who why will with would you your place great good nice best go went get got ' +
		'one two always never every time here there like love loved quite pretty lot lots review rated star stars ' +
		// German
		'aber alle als also am an auch auf aus bei bin bis da dann das dass dem den der des die doch dort du durch ein ' +
		'eine einem einen einer es für gibt hat hatte ich ihr im in ist ja jetzt kann man mit nach nicht noch nur oder ' +
		'schon sehr sich sie sind so über um und uns von vor war was wenn wie wir wird zu zum zur immer gut toll super ' +
		'echt mal ganz'
	).split(' ')
);

/** Words of 3+ letters, lowercased and accent-folded, URLs/handles/hashtags/digits dropped. */
function words(text: string): string[] {
	const cleaned = text.replace(/https?:\/\/\S+/g, ' ').replace(/[@#]\S+/g, ' ');
	return normalizeForSearch(cleaned)
		.split(/[^\p{L}]+/u)
		.filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * A review post's own words: links, mentions and hashtags (every `<a>`) and
 * the `📍 …` pin line are dropped, so addresses, handles and the OSM URL
 * never become "keywords".
 */
export function reviewBodyText(contentHtml: string): string {
	return contentHtml
		.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
		.replace(/<br\s*\/?>|<\/p>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.split('\n')
		.filter((line) => !line.trim().startsWith('📍'))
		.join('\n');
}

/**
 * The most shared words across `reviews` (plain texts), most frequent first,
 * at most `limit`, ignoring words from `placeName`.
 */
export function topKeywords(reviews: readonly string[], placeName = '', limit = 5): string[] {
	const ignore = new Set(words(placeName));
	const counts = new Map<string, number>();
	for (const review of reviews) {
		for (const word of new Set(words(review))) {
			if (ignore.has(word)) continue;
			counts.set(word, (counts.get(word) ?? 0) + 1);
		}
	}
	return [...counts.entries()]
		.filter(([, n]) => n >= 2)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([word]) => word);
}
