/**
 * Hashtag bar logic, ported from Mastodon official web UI.
 * Source: app/javascript/mastodon/components/hashtag_bar.tsx
 * PR: https://github.com/mastodon/mastodon/pull/26499
 *
 * Splits content into body + last line. If the last line is ONLY hashtags
 * and the post has media (or multi-line content), strips the last line from
 * the rendered content and moves those tags to the hashtag bar. The bar
 * shows tags that appear in NEITHER the body NOR the stripped last line.
 */

interface Tag {
	name: string;
}

interface HashtagBarResult {
	/** Content HTML with the last-line hashtags stripped (if applicable). */
	cleanContent: string;
	/** Tag names to display in the hashtag bar below the post. */
	barTags: string[];
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

function normalizeHashtag(hashtag: string): string {
	return (hashtag.startsWith('#') ? hashtag.slice(1) : hashtag).normalize('NFKC');
}

function localeAwareInclude(collection: string[], value: string): boolean {
	const nv = value.normalize('NFKC');
	return collection.some((item) => collator.compare(item.normalize('NFKC'), nv) === 0);
}

/**
 * Detect Mastodon hashtag links in the DOM.
 * Matches <a class="mention hashtag" href="...">#<span>tag</span></a>
 * Also matches the edge case where # is a preceding text node.
 */
function isNodeLinkHashtag(node: Node): node is HTMLAnchorElement {
	if (!(node instanceof HTMLAnchorElement)) return false;
	const text = node.textContent ?? '';
	if (text.startsWith('#')) return true;
	// Edge case: "#<a>tag</a>", hash is previous text node
	const prev = node.previousSibling;
	if (prev?.nodeType === Node.TEXT_NODE && prev.textContent?.endsWith('#')) return true;
	return false;
}

function uniqueHashtags(hashtags: string[]): string[] {
	const groups = new Map<string, string[]>();
	for (const tag of hashtags) {
		const key = tag.toLowerCase();
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key)!.push(tag);
	}
	// Pick the variant with the most uppercase letters (best camelCase)
	return Array.from(groups.values()).map((variants) =>
		variants.reduce((best, current) => {
			const bestScore = Math.abs(
				best.replace(/[^a-z]/gi, '').length - best.replace(/[^A-Z]/gi, '').length
			);
			const currentScore = Math.abs(
				current.replace(/[^a-z]/gi, '').length - current.replace(/[^A-Z]/gi, '').length
			);
			return currentScore > bestScore ? current : best;
		})
	);
}

export function computeHashtagBar(
	contentHtml: string,
	tags: Tag[],
	hasMedia: boolean
): HashtagBarResult {
	const tagNames = tags.map((t) => t.name);

	if (tagNames.length === 0 || !contentHtml.trim()) {
		return { cleanContent: contentHtml, barTags: [] };
	}

	// Parse content into DOM
	const template = document.createElement('template');
	template.innerHTML = contentHtml.trim();
	const lastChild = template.content.lastChild;

	// No element children → nothing to strip
	if (!lastChild || lastChild.nodeType === Node.TEXT_NODE) {
		return { cleanContent: contentHtml, barTags: [] };
	}

	// Separate last line from body
	const lastLineClone = lastChild.cloneNode(true);
	template.content.removeChild(lastChild);
	const contentWithoutLastLine = template;

	// Collect inline hashtags from body (everything except last line)
	const bodyHashtags: string[] = [];
	contentWithoutLastLine.content.querySelectorAll('a[href]').forEach((link) => {
		if (isNodeLinkHashtag(link) && link.textContent) {
			bodyHashtags.push(normalizeHashtag(link.textContent));
		}
	});

	// Check if the last line is ONLY hashtags (no non-hashtag text)
	const lastLineHashtags: string[] = [];
	let onlyHashtags = true;

	Array.from(lastLineClone.childNodes).forEach((node) => {
		if (isNodeLinkHashtag(node) && node.textContent) {
			const normalized = normalizeHashtag(node.textContent);
			// Only count if it's a known tag
			if (localeAwareInclude(tagNames, normalized)) {
				if (!localeAwareInclude(bodyHashtags, normalized)) {
					lastLineHashtags.push(normalized);
				}
			} else {
				onlyHashtags = false;
			}
		} else if (node.nodeType === Node.TEXT_NODE) {
			// Empty text nodes (whitespace) between hashtags are OK
			if (node.nodeValue?.trim()) {
				onlyHashtags = false;
			}
		} else {
			// Any non-hashtag element = not only hashtags
			onlyHashtags = false;
		}
	});

	// Tags in bar = tags NOT in body AND NOT in stripped last line
	const barTags = tagNames.filter((tag) => {
		const normalized = tag.normalize('NFKC');
		return (
			!localeAwareInclude(bodyHashtags, normalized) &&
			!localeAwareInclude(lastLineHashtags, normalized)
		);
	});

	// Strip last line from content if it's only hashtags and post has media
	// (or multi-line content, checked via body having elements)
	const hasMultiLineContent = contentWithoutLastLine.content.childElementCount > 0;
	if (onlyHashtags && lastLineHashtags.length > 0 && (hasMedia || hasMultiLineContent)) {
		return {
			cleanContent: contentWithoutLastLine.innerHTML,
			barTags: uniqueHashtags([...barTags, ...lastLineHashtags])
		};
	}

	return { cleanContent: contentHtml, barTags: uniqueHashtags(barTags) };
}
