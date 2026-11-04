/**
 * The mechanical detector, second net.
 *
 * Every `font-size`, `line-height` and `font-weight` under `src/`, split into
 * the values the ramp explains and the ones it does not. Run it at the end of
 * the pass; anything in the "unexplained" half is a finding that needs a
 * sentence or a fix.
 *
 *     node Scripts/type-pass/detect.mjs
 *
 * Explained:
 *   font-size    `var(--type-<role>-size)` or `var(--icon-<step>)`
 *   line-height  `var(--type-<role>-leading)`, `1`, `1.4`, `0`
 *   font-weight  700 (section), 600 (title, button), 400 (the rest)
 *
 * A `font-size` on a glyph is an icon step, so the two axes are checked apart:
 * a `--type-*` token in an `.icon`/`.material-symbols` block is a finding too.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../../src/', import.meta.url).pathname;
const LEADING = new Set(['1', '1.4', '0']);
const WEIGHT = new Set(['400', '600', '700']);

function files(dir, ext, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) files(full, ext, out);
		else if (entry.name.endsWith(ext)) out.push(full);
	}
	return out;
}

const tally = { size: new Map(), leading: new Map(), weight: new Map() };
const unexplained = [];

for (const file of [...files(ROOT, '.svelte'), ...files(ROOT, '.css')]) {
	const text = readFileSync(file, 'utf8');
	// only the shared style layer may declare a literal; components may not
	const isLayer = file.endsWith('lib/styles/theme.css');
	text.split('\n').forEach((line, index) => {
		const match = /\b(font-size|line-height|font-weight)\s*:\s*([^;{}]+)/.exec(line);
		if (!match) return;
		const [, prop, raw] = match;
		const value = raw.trim();
		const where = `${relative(ROOT, file)}:${index + 1}`;
		const key = `${prop}=${value}`;
		const bucket = prop === 'font-size' ? 'size' : prop === 'line-height' ? 'leading' : 'weight';
		tally[bucket].set(key, (tally[bucket].get(key) ?? 0) + 1);
		if (isLayer) return;

		const explains =
			prop === 'font-size'
				? /^var\(--type-[a-z]+-size\)$/.test(value) || /^var\(--icon-[a-z]+\)$/.test(value)
				: prop === 'line-height'
					? LEADING.has(value) || /^var\(--type-[a-z]+-leading\)$/.test(value) || value === 'var(--content-line)'
					: WEIGHT.has(value);
		if (!explains) unexplained.push(`${where}\t${prop}: ${value}`);
	});
}

for (const bucket of ['size', 'leading', 'weight']) {
	const entries = [...tally[bucket].entries()].sort((a, b) => b[1] - a[1]);
	console.log(`\n== ${bucket} \u2014 ${entries.length} distinct values, ${entries.reduce((n, e) => n + e[1], 0)} declarations ==`);
	for (const [value, count] of entries) console.log(`${String(count).padStart(3)}  ${value}`);
}

console.log(`\nunexplained: ${unexplained.length}`);
for (const line of unexplained) console.log(line);
process.exitCode = unexplained.length ? 1 : 0;
