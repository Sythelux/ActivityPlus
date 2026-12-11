#!/usr/bin/env node
// Fails when a tracked text file contains an em dash (U+2014) or en dash (U+2013).
//   node Scripts/check-dashes.mjs           every tracked file
//   node Scripts/check-dashes.mjs --staged  only lines added in the staged diff (pre-commit hook)
// Write a period, comma, colon or parentheses instead. Where a dash glyph is real
// data, use an escape (`'\u2014'` in JS, `\2014` in CSS) so the source stays clean.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const DASH = /[\u2013\u2014]/;
const SKIP = [/^bun\.lock$/, /\.(woff2?|ttf|otf|png|jpe?g|gif|webp|ico|svgz|mp[34]|webm|pdf|zip)$/i];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
const hits = [];

if (process.argv.includes('--staged')) {
	let file = null;
	let line = 0;
	for (const row of git('diff', '--cached', '-U0', '--no-color', '--diff-filter=ACMR').split('\n')) {
		if (row.startsWith('+++ ')) file = row.slice(4).replace(/^b\//, '');
		else if (row.startsWith('@@')) line = Number(/\+(\d+)/.exec(row)[1]) - 1;
		else if (row.startsWith('+')) {
			line++;
			if (file && !SKIP.some((re) => re.test(file)) && DASH.test(row)) hits.push(`${file}:${line}: ${row.slice(1).trim()}`);
		}
	}
} else {
	for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
		if (SKIP.some((re) => re.test(file))) continue;
		let text;
		try {
			text = readFileSync(file, 'utf8');
		} catch {
			continue;
		}
		if (text.includes('\0')) continue;
		text.split('\n').forEach((l, i) => DASH.test(l) && hits.push(`${file}:${i + 1}: ${l.trim()}`));
	}
}

if (hits.length) {
	console.error(`Em or en dashes found (${hits.length}):\n${hits.join('\n')}`);
	console.error('\nReplace them with a period, comma, colon or parentheses, or an escape where the glyph is data.');
	process.exit(1);
}
