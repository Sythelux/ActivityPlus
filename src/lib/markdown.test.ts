// Manual harness (vitest not yet wired). Exported for a future runner.
//
// Covers `src/lib/markdown.ts`: the escape-first subset renderer
// and its href allowlist. The clamp itself is DOM measurement and is
// reviewer-verified in the browser; everything here is pure string work.
import { renderMarkdown, resolveHref } from './markdown';

const BASE = 'https://lemmy.world';

function expectEq(actual: string, expected: string, what: string): void {
	if (actual !== expected) {
		throw new Error(`${what}\n  expected: ${expected}\n  actual:   ${actual}`);
	}
}

function expectHas(actual: string, needle: string, what: string): void {
	if (!actual.includes(needle)) {
		throw new Error(`${what}: missing ${JSON.stringify(needle)}\n  actual: ${actual}`);
	}
}

function expectLacks(actual: string, needle: string, what: string): void {
	if (actual.includes(needle)) {
		throw new Error(`${what}: unexpectedly contains ${JSON.stringify(needle)}\n  actual: ${actual}`);
	}
}

/** Inline emphasis + code + del. */
export async function testInlineEmphasis(): Promise<void> {
	expectEq(renderMarkdown('**bold**'), '<strong>bold</strong>', 'double asterisk bold');
	expectEq(renderMarkdown('__bold__'), '<strong>bold</strong>', 'double underscore bold');
	expectEq(renderMarkdown('*italic*'), '<em>italic</em>', 'single asterisk italic');
	expectEq(renderMarkdown('_italic_'), '<em>italic</em>', 'single underscore italic');
	expectEq(renderMarkdown('~~gone~~'), '<del>gone</del>', 'strikethrough');
	expectEq(renderMarkdown('a `x` b'), 'a <code>x</code> b', 'code span');

	// A word boundary is required around `_` so snake_case survives intact.
	expectEq(renderMarkdown('snake_case_name'), 'snake_case_name', 'intra-word underscore');
	// Markup inside a code span is never re-parsed.
	expectEq(renderMarkdown('`**not bold**`'), '<code>**not bold**</code>', 'code span shields markup');
}

/** Links: allowlist, relative resolution, image syntax, autolink. */
export async function testLinks(): Promise<void> {
	expectEq(
		renderMarkdown('[t](https://a.example/x)', { baseUrl: BASE }),
		'<a href="https://a.example/x" target="_blank" rel="noopener noreferrer">t</a>',
		'absolute link'
	);
	// Relative links resolve against the peer, never the app origin.
	expectHas(renderMarkdown('[c/meta](/c/meta)', { baseUrl: BASE }), 'href="https://lemmy.world/c/meta"', 'relative link');
	// Dangerous schemes never become anchors; the source stays literal.
	expectLacks(renderMarkdown('[x](javascript:alert(1))'), '<a ', 'javascript: link');
	expectLacks(renderMarkdown('[x](data:text/html,<script>)'), '<a ', 'data: link');
	expectEq(
		renderMarkdown('see https://a.example/p?q=1 done'),
		'see <a href="https://a.example/p?q=1" target="_blank" rel="noopener noreferrer">https://a.example/p?q=1</a> done',
		'bare url autolink'
	);
	// `![alt](url)` renders as a link carrying the alt text, never an <img>.
	const image = renderMarkdown('![a cat](https://a.example/cat.png)', { baseUrl: BASE });
	expectLacks(image, '<img', 'image syntax must not emit an img tag');
	expectHas(image, '>a cat</a>', 'image syntax renders alt text as the link label');

	// resolveHref contract.
	if (resolveHref('https://a.example/', BASE) !== 'https://a.example/') throw new Error('https must pass');
	if (resolveHref('mailto:a@b.example', BASE) !== 'mailto:a@b.example') throw new Error('mailto must pass');
	if (resolveHref('javascript:alert(1)', BASE) !== null) throw new Error('javascript: must be rejected');
	if (resolveHref('vbscript:msgbox', BASE) !== null) throw new Error('vbscript: must be rejected');
	if (resolveHref('/c/meta') !== null) throw new Error('relative link without a base must be rejected');
}

/** Block rows: headings, list prefixes, quotes, line joining. */
export async function testBlockRows(): Promise<void> {
	expectEq(renderMarkdown('# Title'), '<strong>Title</strong>', 'h1 becomes strong');
	expectEq(renderMarkdown('- one'), '<span class="md-li">• one</span>', 'dash bullet');
	expectEq(renderMarkdown('1. one'), '<span class="md-li">1. one</span>', 'ordered item');
	expectEq(renderMarkdown('> quoted'), '<span class="md-quote">quoted</span>', 'quote row');

	// Blank line = paragraph break; a block row starts its own line, so it is
	// joined with no <br> (a <br> there would add a phantom empty row).
	expectEq(renderMarkdown('a\nb'), 'a<br>b', 'single newline');
	expectEq(renderMarkdown('a\n\nb'), 'a<br><br>b', 'blank line');
	// A trailing newline is formatting noise, not a line: it must not become a
	// phantom <br>, or an exactly-10-line post reads as 11 and earns a
	// "Show more". An explicit blank line is still a paragraph break.
	expectEq(renderMarkdown('a\nb\n'), 'a<br>b', 'trailing newline adds no phantom row');
	expectEq(renderMarkdown('a\n\n'), 'a<br>', 'trailing blank line is still a paragraph break');
	expectEq(renderMarkdown('a\n- x\n- y'), 'a<span class="md-li">• x</span><span class="md-li">• y</span>', 'list after text');
	// A hashtag is not a heading.
	expectEq(renderMarkdown('#hashtag'), '#hashtag', 'hashtag is not a heading');
}

/** XSS posture: the renderer only ever emits tags it constructed itself. */
export async function testEscapesUntrustedInput(): Promise<void> {
	expectEq(
		renderMarkdown('<script>alert(1)</script>'),
		'&lt;script&gt;alert(1)&lt;/script&gt;',
		'raw html is literal'
	);
	expectEq(
		renderMarkdown('<img src=x onerror=alert(1)>'),
		'&lt;img src=x onerror=alert(1)&gt;',
		'raw img with handler is literal'
	);
	// Attribute break-out attempt inside a link label.
	expectLacks(renderMarkdown('[x" onmouseover="y](https://a.example/)', { baseUrl: BASE }), 'onmouseover="y"', 'label cannot break out');
	// The internal token sentinel cannot be forged by a peer to reorder output.
	// Stripping the NULs is the whole defence, so the expected output is what
	// remains between them ('0'), not the sentinels themselves.
	expectEq(renderMarkdown('\u00000\u0000'), '0', 'nul sentinel is stripped from source');
	expectEq(
		renderMarkdown('**a** \u00000\u0000 **b**'),
		'<strong>a</strong> 0 <strong>b</strong>',
		'forged sentinel cannot splice a stashed fragment into the output'
	);
	// A quote is escaped once, not twice: `&` becomes `&amp;` exactly one time.
	expectEq(renderMarkdown('a & b'), 'a &amp; b', 'ampersand escaped once');
	expectEq(renderMarkdown('[t](https://a.example/?a=1&b=2)', { baseUrl: BASE }), '<a href="https://a.example/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">t</a>', 'query ampersand in href');
}

/** The real-world Lemmy guidelines post from the ticket. */
export async function testLemmyGuidelinesPost(): Promise<void> {
	const src = [
		'**If you want to create a **NEW** community**, you *do not* have to make a post here.',
		'',
		'- Please include a brief reason for the request.',
		'- For meta discussions, please use [c/meta](https://pawb.social/c/meta).',
		'',
		'> Be nice.'
	].join('\n');
	const out = renderMarkdown(src, { baseUrl: 'https://pawb.social' });
	expectLacks(out, '**', 'no literal double asterisks remain');
	expectLacks(out, '*do not*', 'no literal italic markers remain');
	expectHas(out, '<em>do not</em>', 'italic rendered');
	expectHas(out, 'href="https://pawb.social/c/meta"', 'peer link resolved');
	expectHas(out, '<span class="md-li">• Please include', 'bullet rendered');
	expectHas(out, '<span class="md-quote">Be nice.</span>', 'quote rendered');
	expectEq(renderMarkdown(''), '', 'empty input renders empty string');
}
