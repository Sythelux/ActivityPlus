/**
 * The request gate is an invariant, not a convention.
 *
 * `src/lib/api/http.ts` used to describe two invariants in its header that
 * were both false: five raw `fetch`es skipped `gateFetch` and 31 of 50 client
 * builders never called `guardAppCall`. Nothing caught it, because forgetting
 * was just writing four lines instead of ten.
 *
 * The fix is structural (one factory, `appCall`) plus this file: a scan of
 * `src/lib/api/**` that fails when a builder reaches for `createClient()` on
 * its own, or when a raw `fetch()` appears outside the gate. Adding an
 * unguarded wrapper now means editing an allowlist in a test, which is a
 * review conversation instead of an invisible drift.
 *
 * The behavioural half pins what the factory actually does: refuse to build a
 * client while the breaker is open, feed a rejection back into the breaker
 * (that is how a megalodon 429 becomes visible at all), and stay quiet for the
 * callers that run their own breaker.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auth } from '$lib/stores/auth';
import { appCall } from './index';
import { RateLimitedError } from './http';
import { clearDiscoveryCooldown, isDiscoveryPaused, noteRateLimited } from './rateLimit';

const API_DIR = fileURLToPath(new URL('.', import.meta.url));

/**
 * index.ts is the only module allowed to build a client, and only inside these
 * functions: the factories themselves (they need the client to make one), the
 * socket opener (a socket is not a request, so the request breaker has no say)
 * and `appCall`, which every builder must use instead.
 */
const CLIENT_BUILDERS = ['createClient', 'createClientAsync', 'appCall', 'openSocket'];

/** http.ts is the gate: its bare `fetch` is the implementation it gates everything else with. */
const BARE_FETCH_ALLOWED = new Set(['http.ts']);

/** Blank out comments (keeping line numbers) so prose about `createClient()` is not a violation. */
function blankComments(source: string): string {
	let out = '';
	let i = 0;
	let mode: 'code' | 'line' | 'block' = 'code';
	while (i < source.length) {
		const c = source[i];
		const n = source[i + 1];
		if (mode === 'code') {
			if (c === '/' && n === '/') {
				mode = 'line';
				out += '  ';
				i += 2;
				continue;
			}
			if (c === '/' && n === '*') {
				mode = 'block';
				out += '  ';
				i += 2;
				continue;
			}
			if (c === '"' || c === "'" || c === '`') {
				const quote = c;
				out += c;
				i += 1;
				while (i < source.length) {
					if (source[i] === '\\') {
						out += source[i] + (source[i + 1] ?? '');
						i += 2;
						continue;
					}
					out += source[i];
					i += 1;
					if (source[i - 1] === quote) break;
				}
				continue;
			}
			out += c;
			i += 1;
			continue;
		}
		if (mode === 'line') {
			if (c === '\n') {
				mode = 'code';
				out += '\n';
			} else {
				out += ' ';
			}
			i += 1;
			continue;
		}
		if (c === '*' && n === '/') {
			mode = 'code';
			out += '  ';
			i += 2;
			continue;
		}
		out += c === '\n' ? '\n' : ' ';
		i += 1;
	}
	return out;
}

function apiSources(): { path: string; source: string }[] {
	return readdirSync(API_DIR, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
		.filter((entry) => !/\.(spec|test)\.ts$/.test(entry.name))
		.map((entry) => {
			const path = join(entry.parentPath ?? (entry as unknown as { path: string }).path, entry.name);
			return { path: relative(API_DIR, path).split('\\').join('/'), source: readFileSync(path, 'utf8') };
		})
		.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Name of the nearest top-level declaration at or above `index`, or ''.
 *
 * Both spellings count: `function foo()` and `const foo = async () => {}`. The
 * first version only matched `function`, so an arrow-function builder written
 * directly below an allowlisted factory (`appCall`, `openSocket`) inherited
 * that factory's name and passed the scan, the exact hole this file exists to
 * close. Top-level only (column 0): a `const client = createClient()` inside a
 * builder is the client being bound, not a declaration owning it.
 */
function enclosingDeclaration(lines: string[], index: number): string {
	for (let i = index; i >= 0; i -= 1) {
		const fn = lines[i].match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)/);
		if (fn) return fn[1];
		const assigned = lines[i].match(
			/^(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\(|function\b|[A-Za-z0-9_$]+\s*=>)/
		);
		if (assigned) return assigned[1];
	}
	return '';
}

describe('request gate invariant', () => {
	const files = apiSources();

	it('walks the api sources (a broken walk must not pass vacuously)', () => {
		expect(files.length).toBeGreaterThan(10);
		expect(files.map((f) => f.path)).toContain('http.ts');
		expect(files.map((f) => f.path)).toContain('index.ts');
	});

	it('builds a megalodon client only inside the gate factory', () => {
		const violations: string[] = [];
		for (const file of files) {
			const lines = blankComments(file.source).split('\n');
			lines.forEach((line, number) => {
				if (!/createClient\s*\(/.test(line)) return;
				const owner = enclosingDeclaration(lines, number);
				if (file.path !== 'index.ts') {
					violations.push(
						`${file.path}:${number + 1} builds a client inside ${owner || 'unknown'}: use appCall()`
					);
					return;
				}
				if (!CLIENT_BUILDERS.includes(owner)) {
					violations.push(
						`${file.path}:${number + 1} builds a client inside ${owner || 'unknown'}, which is not a sanctioned factory: use appCall()`
					);
				}
			});
		}
		expect(violations).toEqual([]);
	});

	it('keeps the allowlist honest (every sanctioned factory still exists)', () => {
		const index = files.find((f) => f.path === 'index.ts');
		expect(index).toBeDefined();
		for (const name of CLIENT_BUILDERS) {
			expect(index?.source).toMatch(
				new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${name}\\b`)
			);
		}
	});

	it('sends every raw fetch through gateFetch', () => {
		const violations: string[] = [];
		for (const file of files) {
			const bare = [...blankComments(file.source).matchAll(/(?<![.\w])fetch\s*\(/g)];
			if (bare.length === 0) continue;
			if (!BARE_FETCH_ALLOWED.has(file.path)) {
				violations.push(`${file.path}: ${bare.length} raw fetch( call(s), use gateFetch()`);
				continue;
			}
			// The gate itself owns exactly one bare fetch; a second one in
			// http.ts is a leak out of the gate.
			if (bare.length !== 1) {
				violations.push(`${file.path}: expected exactly 1 bare fetch, found ${bare.length}`);
			}
		}
		expect(violations).toEqual([]);
	});
});

describe('appCall', () => {
	beforeEach(() => {
		// A token is all createClient() needs; the store's setToken does not touch
		// the network (setServerUri would, it kicks off detection).
		auth.setToken('test-token');
		clearDiscoveryCooldown();
	});

	afterEach(() => {
		clearDiscoveryCooldown();
	});

	it('refuses to build a client while the breaker is open', async () => {
		noteRateLimited(60_000);
		let ran = false;
		await expect(
			appCall(async () => {
				ran = true;
				return 'unreachable';
			})
		).rejects.toBeInstanceOf(RateLimitedError);
		expect(ran).toBe(false);
	});

	it('feeds a rejected request into the breaker (the only visible megalodon 429)', async () => {
		const limited = Object.assign(new Error('Too Many Requests'), {
			response: { status: 429, headers: {} }
		});
		await expect(
			appCall(async () => {
				throw limited;
			})
		).rejects.toBe(limited);
		expect(isDiscoveryPaused()).toBe(true);
	});

	it('stays quiet for callers that track their own breaker', async () => {
		const limited = Object.assign(new Error('Too Many Requests'), {
			response: { status: 429, headers: {} }
		});
		await expect(
			appCall(
				async () => {
					throw limited;
				},
				{ silent: true }
			)
		).rejects.toBe(limited);
		expect(isDiscoveryPaused()).toBe(false);
	});
});
