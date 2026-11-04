/**
 * Phase 1 sweep: map every literal type size onto the seven roles
 * and every icon glyph onto the six icon steps, by job, and normalise leading
 * and weight to the rule.
 *
 * The decision is per CSS rule block, because size, leading and weight in one
 * block belong to one role. Only `<style>` bodies are touched in `.svelte`.
 *
 *     node Scripts/type-pass/sweep.mjs            # plan
 *     node Scripts/type-pass/sweep.mjs --apply    # rewrite
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../../src/', import.meta.url).pathname;
const APPLY = process.argv.includes('--apply');

/** Existing value → role. Nothing below 16 is ambiguous: the value is the job. */
const VALUE_ROLE = {
	'0.5625rem': 'meta',
	'0.625rem': 'meta',
	'0.6875rem': 'meta',
	'0.7rem': 'meta',
	'0.75rem': 'small',
	'0.8125rem': 'body',
	'0.85rem': 'body',
	'0.875rem': 'button',
	'0.9375rem': 'section',
	'1.375rem': 'title'
};

/**
 * Hand decisions, keyed by `file:line of the font-size`. Each one is a site the
 * keyword tables cannot name: a field that reads like a title, a heading that is
 * a card section, a glyph whose class says nothing about its job.
 */
const OVERRIDES = {
	'lib/components/StatusCard.svelte:2111': 'small', // .edited-marker is running text, not a pin
	'lib/components/ListEditor.svelte:936': 'button', // .dialog-name is an input
	'lib/components/ProfileAboutPane.svelte:465': 'icon:inline', // .link-verified is a glyph
	'lib/components/ProfileAboutPane.svelte:515': 'small', // .claim-state is a state label
	'lib/components/settings/AccountSettings.svelte:122': 'icon:inline', // .external is a glyph
	'lib/components/PlaceInfoCard.svelte:59': 'section', // .info-title is a card section
	'lib/components/PlaceCard.svelte:126': 'icon:inline', // the pin beside the place name
	'lib/components/MapEmbed.svelte:160': 'icon:hero', // the map pin itself
	'lib/components/EventCardShell.svelte:115': 'title', // .day-num is the tile numeral
	'lib/components/EventDetailView.svelte:248': 'title', // .day-num is the tile numeral
	'lib/components/HistorySparkline.svelte:69': 'icon:inline', // .arrow is a glyph, not text
	'routes/accounts/[acct]/+layout.svelte:630': 'title', // the narrow-screen cover name degrades to title
	'routes/places/[osmType]/[id]/+page.svelte:238': 'small', // .contact dt is a field label
	'routes/places/+page.svelte:250': 'section', // .card-title is a category heading
	'routes/settings/+layout.svelte:343': 'body' // a search-result row title, not a heading
};

/**
 * Selector keywords that name a job a size cannot, in priority order.
 *
 * `title` is an entity's name on a hero band or a card (a group, a place, a
 * channel, a review, the wordmark). Every `*-title` that is a *heading*:
 * a card section, a settings group, a dialog, a pane, is `section`, which is
 * why the generic `-title` sits in the section block: a heading is a heading
 * whatever it is called.
 */
const KEYWORD_ROLE = [
	[/\.cover-name\b/, 'display'],
	[/-brand\b|\.brand-text\b|\.event-title\b|featured-title|tag-detail-title|page-title|\.tag-title\b|\.title\b|\.tile-name\b|\.place-name\b|channel-name|[-.]review-title/, 'title'],
	[/-time\b|-count\b|-duration\b|-meta\b|attribution|-dot\b/, 'meta'],
	[/-acct\b|-handle\b|-badge\b|-hint\b|-sub\b|-note\b|-footnote\b|-desc\b|-caption\b|-address\b|-detail\b|-explainer\b|-facts\b/, 'small'],
	[/input|textarea|rename|-btn\b|button|-action\b|\.tab\b|-link\b|-state\b|-field\b|\.select\b/, 'button'],
	[/-heading\b|-head\b|\.subhead\b|-title\b|dialog-name|heading/, 'section']
];

/** A block that declares a type property on a glyph, not on text. */
const ICON_SELECTOR =
	/material-(icons|symbols)|-icon\b|\.icon\b|-icon\b|-arrow\b|-chevron\b|\.arrow\b|\.chevron\b|-caret\b|-pin\b|-marker\b|\.marker\b|-glyph\b|-star\b|\.star\b|\.play\b|-plus\b|-check\b|\.check\b|-globe\b|avatar-fallback|placeholder-icon/;

function remToPx(value) {
	const rem = /^([\d.]+)rem$/.exec(value);
	if (rem) return Number(rem[1]) * 16;
	const px = /^([\d.]+)px$/.exec(value);
	if (px) return Number(px[1]);
	return null;
}

/** The icon ladder, by job. Ordered: the first match wins. */
function iconStep(selector, value) {
	const px = remToPx(value) ?? 0;
	// empty state: the big glyph, and the compact variant's smaller step
	if (/empty-icon/.test(selector)) return px >= 48 ? 'icon-empty' : 'icon-feature';
	// structural controls
	if (/waffle-icon/.test(selector)) return 'icon-standard';
	// hero: play badges and pins
	if (/play-badge|featured[^,{]*\.play\b|tile-pin|\.marker\b|-marker\b/.test(selector)) return 'icon-hero';
	// feature: a featured or fallback glyph standing in for an image
	if (/avatar-fallback|placeholder-icon|tile-glyph|reveal-icon|forbidden-icon/.test(selector)) return 'icon-feature';
	// standard: a control that is its own button
	if (/icon-btn|popup-btn|select-icon|\.ctl\b|\.star\b/.test(selector)) return 'icon-standard';
	// nav: menus, rows and the affordances that open them
	if (
		/nav-icon|tab-icon|menu-icon|action-icon|verb-icon|recent-entry|entry-icon|lead-icon|column-reason|setting-reason|admin-lead|keyoxide|chevron|-arrow\b|\.arrow\b|search-icon|clear-icon|share-plus|hint-icon|join-prompt-icon|title-icon/.test(
			selector
		)
	)
		return 'icon-nav';
	// inline: a glyph inside a run of text or a small chip
	if (/chip-remove|media-remove|to-pill|brand-plus|external\b|link-verified|rail-toggle|visibility-arrow/.test(selector))
		return 'icon-inline';
	// unclassified glyph: keep the nearest step it has today
	if (px >= 40) return 'icon-hero';
	if (px >= 28) return 'icon-feature';
	if (px >= 22) return 'icon-standard';
	if (px >= 18) return 'icon-nav';
	return 'icon-inline';
}

function files(dir, ext, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) files(full, ext, out);
		else if (entry.name.endsWith(ext)) out.push(full);
	}
	return out;
}

/** The role, or the icon step, a block's font-size lands on. */
function decide(selector, value, where) {
	const override = OVERRIDES[where];
	if (override?.startsWith('icon:')) return { icon: override.slice(5), why: 'override' };
	if (override) return { role: override, why: 'override' };
	if (ICON_SELECTOR.test(selector)) return { icon: iconStep(selector, value), why: 'glyph' };
	const px = remToPx(value);
	if (px === null) return { role: 'body', why: 'unreadable' };
	// 16, 17 and 18 belong to both axes, so the job decides
	if (px >= 16 && px <= 18) {
		for (const [pattern, role] of KEYWORD_ROLE) if (pattern.test(selector)) return { role, why: 'job' };
		return { role: px >= 18 ? 'section' : 'button', why: 'value' };
	}
	if (px === 20) {
		for (const [pattern, role] of KEYWORD_ROLE) if (pattern.test(selector)) return { role, why: 'job' };
		return { role: 'section', why: 'value' };
	}
	if (px === 24 || px === 26) return { role: 'title', why: 'value' };
	if (px === 28) return { role: 'title', why: 'value' };
	if (px >= 32) return { role: 'display', why: 'value' };
	for (const [pattern, role] of KEYWORD_ROLE) if (pattern.test(selector)) return { role, why: 'job' };
	return { role: VALUE_ROLE[value] ?? 'body', why: 'value' };
}

/** line-height → the four permitted forms: paired rem, 1, 1.4, or absent. */
function leading(role, icon, value) {
	if (icon) return remToPx(value) === null ? value : '1';
	const unitless = /^[\d.]+$/.test(value) ? Number(value) : null;
	if (unitless !== null && unitless >= 1.35) return '1.4';
	if (value === '0' || value === '1' || value === '1.4') return value;
	return `var(--type-${role}-leading)`;
}

/** font-weight → the rule: 700 for section, 600 for title and button, 400 else. */
function weight(role) {
	if (role === 'section') return '700';
	if (role === 'title' || role === 'button') return '600';
	return '400';
}

function styleRanges(text, isSvelte) {
	if (!isSvelte) return [[0, text.length]];
	const ranges = [];
	const re = /<style[^>]*>([\s\S]*?)<\/style>/g;
	let match;
	while ((match = re.exec(text))) {
		const start = match.index + match[0].indexOf('>') + 1;
		ranges.push([start, start + match[1].length]);
	}
	return ranges;
}

const edits = [];
const unclassified = [];

for (const file of [...files(ROOT, '.svelte'), ...files(ROOT, '.css')]) {
	const text = readFileSync(file, 'utf8');
	const lines = text.split('\n');
	const offsets = [0];
	for (const line of lines) offsets.push(offsets.at(-1) + line.length + 1);
	const ranges = styleRanges(text, file.endsWith('.svelte'));
	const inStyle = (index) => ranges.some(([start, end]) => offsets[index] >= start && offsets[index] < end);
	const short = file.slice(file.indexOf('/src/') + 5);

	let selector = '';
	let inBlock = false;
	for (let i = 0; i < lines.length; i++) {
		if (!inStyle(i)) {
			inBlock = false;
			continue;
		}
		if (inBlock) {
			if (/^\s*\}/.test(lines[i])) inBlock = false;
			continue;
		}
		const open = /^\s*([^;{}]+?)\s*\{\s*$/.exec(lines[i]);
		if (!open) continue;
		selector = open[1].trim().replace(/\s+/g, ' ');
		inBlock = true;
		const block = [];
		for (let j = i + 1; j < lines.length && !/^\s*\}/.test(lines[j]); j++) block.push(j);
		const sizeIndex = block.find((j) => /\bfont-size\s*:/.test(lines[j]));
		if (sizeIndex === undefined) continue;
		const value = /font-size\s*:\s*([^;{}]+)/.exec(lines[sizeIndex])[1].trim();
		const where = `${short}:${sizeIndex + 1}`;
		const decision = decide(selector, value, where);
		if (decision.why === 'job' || decision.why === 'value') {
			const px = remToPx(value);
			if (px !== null && px >= 16 && px <= 18) unclassified.push(`${where}\t${value}\t${decision.role}\t${selector}`);
		}
		edits.push({
			file,
			short,
			index: sizeIndex,
			prop: 'font-size',
			from: value,
			to: decision.icon ? `var(--${decision.icon})` : `var(--type-${decision.role}-size)`,
			label: decision.icon ?? decision.role,
			selector
		});
		for (const index of block) {
			const lead = /\bline-height\s*:\s*([^;{}]+)/.exec(lines[index]);
			if (lead)
				edits.push({
					file,
					short,
					index,
					prop: 'line-height',
					from: lead[1].trim(),
					to: leading(decision.role, decision.icon, lead[1].trim())
				});
			const bold = /\bfont-weight\s*:\s*([^;{}]+)/.exec(lines[index]);
			if (bold)
				edits.push({
					file,
					short,
					index,
					prop: 'font-weight',
					from: bold[1].trim(),
					to: decision.icon ? '400' : weight(decision.role)
				});
		}
	}
}

for (const edit of edits) {
	if (edit.from === edit.to) continue;
	const label = edit.prop === 'font-size' ? ` [${edit.label}] ${edit.selector}` : '';
	console.log(`${edit.short}:${edit.index + 1}\t${edit.prop}\t${edit.from} → ${edit.to}${label}`);
}

if (APPLY) {
	const byFile = new Map();
	for (const edit of edits) {
		if (edit.from === edit.to) continue;
		if (!byFile.has(edit.file)) byFile.set(edit.file, readFileSync(edit.file, 'utf8').split('\n'));
		const lines = byFile.get(edit.file);
		lines[edit.index] = lines[edit.index].replace(
			new RegExp(`(${edit.prop}\\s*:\\s*)[^;{}]+`),
			(_, prefix) => `${prefix}${edit.to}`
		);
	}
	for (const [file, lines] of byFile) writeFileSync(file, lines.join('\n'));
	console.error(`rewrote ${byFile.size} files, ${edits.filter((e) => e.from !== e.to).length} declarations`);
}
