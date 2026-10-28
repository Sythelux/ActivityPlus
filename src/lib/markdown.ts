/**
 * Minimal, escape-first markdown renderer for UNTRUSTED peer text.
 *
 * Scope is deliberately small: Lemmy community posts are authored
 * in markdown, every other server sends HTML that the server already rendered.
 * This module is a pure string-in/string-out function with **no DOM access**:
 * a DOM-based parser would silently do nothing under SSR, where DOMPurify's
 * `isSupported` is `false` and `sanitizeHtml()` degrades to a passthrough.
 *
 * Safety model: every tag in the output is constructed here, and every text
 * fragment is escaped before it is placed inside one. Attacker input can never
 * become markup. `href`s additionally pass a scheme allowlist. The caller still
 * runs the result through `sanitizeHtml` as a second net.
 *
 * Supported: `**bold**`, `*italic*`, `` `code` ``, `~~del~~`, `[text](url)`,
 * bare-URL autolink, `-`/`*`/`+`/`1.` prefixed list lines, `>` quote lines,
 * and `#` headings (rendered as `<strong>`; the 2013 look has no heading
 * style). Deliberately unsupported: raw HTML passthrough, inline images,
 * tables, nested lists, task lists, fenced code blocks, reference links.
 */

export interface MarkdownOptions {
	/**
	 * Origin used to resolve relative links. Lemmy bodies are written against
	 * the peer's own UI, so `/c/meta` must resolve against the peer, not the
	 * Activity+ origin (which would 404 in the SPA).
	 */
	baseUrl?: string;
}

/** Schemes a peer-supplied link may use. `javascript:`/`data:` never pass. */
const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'mailto:']);

/** Line-leading `- `/`* `/`+ ` → an unordered list line. */
const BULLET_RE = /^[-*+][ \t]+(.*)$/;
/** Line-leading `1. ` / `1) ` → an ordered list line. */
const ORDERED_RE = /^(\d{1,9})[.)][ \t]+(.*)$/;
/** Line-leading `> ` → a quote line. */
const QUOTE_RE = /^>[ \t]?(.*)$/;
/** Line-leading `#`..`######` followed by a space → a heading line. */
const HEADING_RE = /^#{1,6}[ \t]+(.*)$/;

/** Bare URL in running text (never inside a link). */
const AUTOLINK_RE = /(^|[^\w@/])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
/** Trailing punctuation that is almost never part of the URL itself. */
const TRAILING_JUNK_RE = /[.,;:!?]+$/;

/**
 * Sentinel for lifted fragments. NUL is stripped from the source in
 * `renderMarkdown`, so a peer cannot forge a token and inject a stashed
 * fragment out of order.
 */
const TOKEN = '\u0000';
const TOKEN_RE = /\u0000(\d+)\u0000/g;

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** Inverse of `escapeHtml` for the five entities this module emits. */
function unescapeHtml(text: string): string {
	return text
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&gt;/g, '>')
		.replace(/&lt;/g, '<')
		.replace(/&amp;/g, '&');
}

/**
 * Resolve + allowlist a peer-supplied URL. Returns `null` when the link must
 * not become an anchor (disallowed scheme, unparseable, or a relative path
 * with no `baseUrl` to resolve against).
 */
export function resolveHref(raw: string, baseUrl?: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	let url: URL;
	try {
		url = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
	} catch {
		return null;
	}
	if (!ALLOWED_SCHEMES.has(url.protocol)) return null;
	return url.toString();
}

function anchor(href: string, label: string): string {
	return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

/**
 * Inline pass over one already-escaped line. Order matters: code spans are
 * lifted out first so their contents are never re-parsed, then images and
 * links, then bare URLs, then the remaining emphasis. Lifted fragments are
 * restored last, after every regex has run.
 */
function renderInline(escaped: string, baseUrl: string | undefined): string {
	const tokens: string[] = [];
	const stash = (html: string): string => {
		tokens.push(html);
		return `${TOKEN}${tokens.length - 1}${TOKEN}`;
	};

	// `code`: content is already escaped, never re-parsed.
	let out = escaped.replace(/`([^`\n]+)`/g, (_match, code: string) =>
		stash(`<code>${code}</code>`)
	);

	// `![alt](url)` → a link carrying the alt text. No <img> in body text: an
	// attacker-chosen `src` is a tracking beacon, and a tall image wrecks both
	// the line clamp and the masonry column height.
	out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt: string, raw: string) => {
		const href = resolveHref(unescapeHtml(raw), baseUrl);
		if (!href) return match;
		const label = alt ? renderInline(alt, baseUrl) : escapeHtml(unescapeHtml(raw));
		return stash(anchor(href, label));
	});

	// `[text](url)`
	out = out.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (match, text: string, raw: string) => {
		const href = resolveHref(unescapeHtml(raw), baseUrl);
		if (!href) return match;
		return stash(anchor(href, renderInline(text, baseUrl)));
	});

	// Bare URLs in running text; Lemmy bodies are full of them.
	out = out.replace(AUTOLINK_RE, (match, lead: string, url: string) => {
		const cleaned = url.replace(TRAILING_JUNK_RE, '');
		if (!cleaned) return match;
		const href = resolveHref(unescapeHtml(cleaned), baseUrl);
		if (!href) return match;
		return `${lead}${stash(anchor(href, cleaned))}${url.slice(cleaned.length)}`;
	});

	out = out
		.replace(/\*\*([^\n]+?)\*\*/g, '<strong>$1</strong>')
		.replace(/__([^\n]+?)__/g, '<strong>$1</strong>')
		.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
		.replace(/(^|[^_\w])_([^_\n]+?)_(?!_)/g, '$1<em>$2</em>')
		.replace(/~~([^\n]+?)~~/g, '<del>$1</del>');

	return out.replace(TOKEN_RE, (_match, index: string) => tokens[Number(index)] ?? '');
}

/** One source line → one output line, plus whether it is a block-level row. */
function renderLine(line: string, baseUrl: string | undefined): { html: string; block: boolean } {
	if (line.trim() === '') return { html: '', block: false };

	const heading = HEADING_RE.exec(line);
	if (heading) return { html: `<strong>${renderInline(escapeHtml(heading[1]), baseUrl)}</strong>`, block: false };

	const quote = QUOTE_RE.exec(line);
	if (quote) {
		return { html: `<span class="md-quote">${renderInline(escapeHtml(quote[1]), baseUrl)}</span>`, block: true };
	}

	const bullet = BULLET_RE.exec(line);
	if (bullet) {
		return { html: `<span class="md-li">• ${renderInline(escapeHtml(bullet[1]), baseUrl)}</span>`, block: true };
	}

	const ordered = ORDERED_RE.exec(line);
	if (ordered) {
		return {
			html: `<span class="md-li">${ordered[1]}. ${renderInline(escapeHtml(ordered[2]), baseUrl)}</span>`,
			block: true
		};
	}

	return { html: renderInline(escapeHtml(line), baseUrl), block: false };
}

/**
 * Render the supported markdown subset to HTML.
 *
 * Plain lines are joined with `<br>` (a blank line therefore yields `<br><br>`,
 * a paragraph break) and the card's `white-space: pre-wrap` never has to
 * contribute a break of its own. Block rows (list/quote) are joined with
 * nothing at all: the block box already starts its own line, and a `<br>`
 * beside it would add a phantom empty row.
 *
 * Pure: no DOM, no globals, no I/O.
 */
export function renderMarkdown(src: string, options: MarkdownOptions = {}): string {
	if (!src) return '';
	const baseUrl = options.baseUrl;
	const rows = src
		.replace(/\r\n?/g, '\n')
		// A single trailing newline is a source-formatting artefact, not a line.
		// Keeping it would emit a trailing <br>, adding a phantom rendered row
		// that pushes a 10-line post over the 10-line clamp cap. An explicit
		// trailing blank line ("a\n\n") is a real paragraph break and stays.
		.replace(/\n$/, '')
		// NUL is the internal token sentinel; a peer must never be able to emit it.
		.replace(/\u0000/g, '')
		.split('\n')
		.map((line) => renderLine(line, baseUrl));

	let out = '';
	for (let i = 0; i < rows.length; i += 1) {
		if (i > 0 && !rows[i - 1].block && !rows[i].block) out += '<br>';
		out += rows[i].html;
	}
	return out;
}
