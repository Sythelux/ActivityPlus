/**
 * The second half of the phase 1 sweep: blocks that declare a
 * weight or a leading but no size of their own. They inherit their size from a
 * parent, so the size sweep never saw them; the weight rule still applies, and
 * the role comes from the selector.
 *
 *     node Scripts/type-pass/inherit.mjs           # plan
 *     node Scripts/type-pass/inherit.mjs --apply
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../../src/', import.meta.url).pathname;
const APPLY = process.argv.includes('--apply');

/** A control's label: the button role, whatever its inherited size is. */
const BUTTON = /-btn\b|button|-action\b|\.tab\b(?!\-)|-submit\b|-link\b|-confirm|cover\b|-toggle\b|selected|chip-label|spoiler/;

/** A row's own title is body copy: the section step is for page sections. */
const BODY = /row-title|tile-score|entry-name/;

function weight(role) {
	if (role === 'section') return '700';
	if (role === 'title' || role === 'button') return '600';
	return '400';
}

function roleFor(selector) {
	if (BODY.test(selector)) return 'body';
	if (BUTTON.test(selector)) return 'button';
	if (/-title\b|-heading\b|-head\b/.test(selector)) return 'section';
	return 'body';
}

function files(dir, ext, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) files(full, ext, out);
		else if (entry.name.endsWith(ext)) out.push(full);
	}
	return out;
}

const edits = [];
for (const file of [...files(ROOT, '.svelte'), ...files(ROOT, '.css')]) {
	if (file.endsWith('lib/styles/theme.css')) continue;
	const text = readFileSync(file, 'utf8');
	const lines = text.split('\n');
	const short = file.slice(file.indexOf('/src/') + 5);
	let selector = '';
	let inBlock = false;
	for (let i = 0; i < lines.length; i++) {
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
		if (block.some((j) => /\bfont-size\s*:/.test(lines[j]))) continue;
		const role = roleFor(selector);
		for (const index of block) {
			const bold = /\bfont-weight\s*:\s*([^;{}]+)/.exec(lines[index]);
			if (bold && bold[1].trim() !== weight(role))
				edits.push({ file, short, index, prop: 'font-weight', from: bold[1].trim(), to: weight(role), selector, role });
		}
	}
}

for (const edit of edits) console.log(`${edit.short}:${edit.index + 1}\t${edit.prop}\t${edit.from} → ${edit.to}\t[${edit.role}] ${edit.selector}`);

if (APPLY) {
	const byFile = new Map();
	for (const edit of edits) {
		if (!byFile.has(edit.file)) byFile.set(edit.file, readFileSync(edit.file, 'utf8').split('\n'));
		const lines = byFile.get(edit.file);
		lines[edit.index] = lines[edit.index].replace(/(font-weight\s*:\s*)[^;{}]+/, (_, p) => `${p}${edit.to}`);
	}
	for (const [file, lines] of byFile) writeFileSync(file, lines.join('\n'));
	console.error(`rewrote ${edits.length} declarations in ${byFile.size} files`);
}
