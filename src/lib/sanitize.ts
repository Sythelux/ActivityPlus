import DOMPurify from 'dompurify';

/**
 * Sanitize status content / display-name HTML before injecting it with {@html}.
 * Remote HTML from the API is generally already sanitized, but we never trust it
 * for rendering. Mirrors the legacy dompurify usage in `src.bak/util.ts`.
 */
export function sanitizeHtml(html: string): string {
	return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}