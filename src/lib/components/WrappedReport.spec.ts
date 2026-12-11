import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const page = readFileSync('src/lib/components/WrappedReport.svelte', 'utf8');
const root = readFileSync('src/routes/wrapped/+page.svelte', 'utf8');
const year = readFileSync('src/routes/wrapped/[year]/+page.svelte', 'utf8');

describe('wrapped page (structural)', () => {
	it('uses tokens only', () => {
		expect(page).not.toMatch(/:\s*#[0-9a-fA-F]{3,8}\b/);
		expect(page).not.toMatch(/rgba?\(/);
		expect(page).not.toMatch(/var\(--[\w-]+,/);
	});
	it('has no uppercase, tracked small caps or pill radius', () => {
		expect(page).not.toMatch(/text-transform\s*:\s*uppercase/);
		expect(page).not.toMatch(/letter-spacing/);
		expect(page).not.toMatch(/border-radius:\s*(9\d*px|50px|9999px|50%)/);
		expect(page).not.toContain('<MasonryGrid');
	});
	it('uses the card frame and vocabulary, one column', () => {
		expect(page).toContain('page-frame page-frame--card');
		expect(page).toMatch(/\.stack \{[^}]*gap: 16px/);
		expect(page).toContain('card-surface');
		expect(page).toMatch(/border-top: 3px solid var\(--area-profile\)/);
		expect(page).toContain('<StatusCard');
	});
	it('shares through the composer seam and marks the report read', () => {
		expect(page).toContain("composerTrigger.set('topbar-share')");
		expect(page).toContain('composerDraft.set(');
		expect(page).toContain('markRead(');
	});
	it('hides the archetype until revealed and remembers it', () => {
		expect(page).toContain('readWrappedRevealed(');
		expect(page).toContain('writeWrappedRevealed(');
		expect(page).toContain('page_archetype_hidden');
		expect(page).toContain('page_reveal');
		expect(page).toContain('<WrappedArchetypeArt');
	});
	it('copies the share link with a confirmation', () => {
		expect(page).toContain('navigator.clipboard.writeText(report.share_url)');
		expect(page).toContain('page_link_copied');
		expect(page).toContain('<Notice');
	});
	it('shows the numbers and the popular post with plural strings', () => {
		expect(page).toContain('page_stat_hashtag, { count: hashtag.count }');
		expect(page).toContain('page_boosted, { count: topStatus.reblogs_count }');
	});
	it('degrades for schema 1 and shows an empty state', () => {
		expect(page).toContain('report.schema_version === 1');
		expect(page).toContain('page_legacy_note');
		expect(page).toContain('<EmptyState');
		expect(page).toMatch(/\{#if v2\}/);
	});
	it('routes render the report, pinned by year when given', () => {
		expect(root).toContain('<WrappedReport />');
		expect(year).toContain('<WrappedReport year=');
	});
});
