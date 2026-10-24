// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import { topKeywords, reviewBodyText } from './keywords';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testTopKeywords(): void {
	const reviews = [
		'Classic currywurst, quick queue 4/5 📍 Curry 36, Berlin https://www.openstreetmap.org/node/30022140 #PlaceReview',
		'Best currywurst in Kreuzberg but the queue is long',
		'Die Currywurst ist super, lange Schlange',
		'Fries were soggy'
	];
	const words = topKeywords(reviews, 'Curry 36');
	assert(words[0] === 'currywurst', `most shared first, got ${words}`);
	assert(words.includes('queue'), `queue is shared by two reviews, got ${words}`);
	assert(!words.includes('fries') && !words.includes('curry') && !words.includes('placereview'), `singletons, the name and tags dropped, got ${words}`);
	assert(topKeywords([]).length === 0, 'no reviews -> none');
}

export function testReviewBodyText(): void {
	const html =
		'<p><span class="h-card"><a href="https://x/@NafiTheBear" class="u-url mention">@<span>NafiTheBear</span></a></span></p>' +
		'<p>📍 Brandenburg Gate, 1, Pariser Platz, Mitte, Berlin<br><a href="https://www.openstreetmap.org/way/1">openstreetmap.org/way/1</a></p>' +
		'<p>Packed with tour groups at noon.</p>';
	const text = reviewBodyText(html);
	assert(text.includes('Packed with tour groups') && !/nafi|mitte|openstreetmap/i.test(text), `only the review's own words, got ${JSON.stringify(text)}`);
}
