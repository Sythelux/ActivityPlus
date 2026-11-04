/**
 * One notification is one surface.
 *
 * A notification used to render a whole status card inside its own card: two
 * hairlines, two rest shadows, and the status content inset by both paddings.
 * `vitest.config.ts` runs Node only, so a component cannot be rendered here;
 * what IS testable is the source, and this rule is exactly the kind a rendering
 * assertion would have caught. It pins the shape of the fix rather than the
 * symptom: the embedded card asks for the flat variant, nothing reaches into
 * `.card-surface` from the outside, and the feed keeps the real card.
 *
 * Keep this narrow. It guards the notification surface it names; it is not
 * a general CSS linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function source(name: string): string {
	return readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');
}

/** The rule body for `.status-card--flat`, so assertions name the declaration not the file. */
function flatRule(css: string): string {
	const start = css.indexOf('.status-card--flat');
	const end = css.indexOf('}', start);
	return start === -1 ? '' : css.slice(start, end);
}

describe('the notification surface', () => {
	const notificationCard = source('NotificationCard.svelte');
	const statusCard = source('StatusCard.svelte');

	it('embeds the status through the flat variant, not through a second card', () => {
		expect(notificationCard).toMatch(/<StatusCard[^>]*\schrome="flat"/);
		// A style override from the outside would leave the inner card's own
		// chrome in place and win only by specificity. The card has to know.
		expect(notificationCard).not.toMatch(/:global\(\.card-surface/);
	});

	it('draws exactly one hairline and one rest shadow per notification', () => {
		// The notification card owns the surface; the embedded status contributes
		// none. Two shadows in one component is the old double-chrome.
		expect(notificationCard.match(/box-shadow\s*:/g) ?? []).toHaveLength(1);
		expect(notificationCard.match(/border\s*:\s*1px solid/g) ?? []).toHaveLength(1);
	});

	it('puts the flat variant in the card, dropping border, fill, shadow and radius', () => {
		const flat = flatRule(statusCard);
		expect(flat).not.toBe('');
		expect(flat).toMatch(/border:\s*none/);
		expect(flat).toMatch(/background:\s*transparent/);
		expect(flat).toMatch(/box-shadow:\s*none/);
		expect(flat).toMatch(/border-radius:\s*0/);
	});

	it('keeps the shared card recipe for the feed', () => {
		// The one call site that is not a notification: the timeline, the detail
		// page and every other list still get the real card.
		expect(statusCard).toContain("chrome === 'flat'");
		expect(statusCard).toContain("'card-surface card-surface--interactive'");
	});

	it('aligns the embedded content with the header by cancelling one padding', () => {
		// The status card keeps its own 16px interior padding; the notification
		// keeps its header inset. The token is the only place that number lives,
		// so the two cannot drift apart.
		expect(notificationCard.match(/--notification-card-pad-x:\s*16px/g) ?? []).toHaveLength(1);
		expect(notificationCard).toContain('padding: 12px var(--notification-card-pad-x)');
		expect(notificationCard).toContain('margin: 8px calc(var(--notification-card-pad-x) * -1) 0');
	});
});
