/**
 * The pre-hydration copy of each theme.
 *
 * `app.html` picks a theme from localStorage before the first paint and sets
 * `data-theme` on <html>, so a Dark session never flashes the Light fallback.
 * That only works while `theme.css` carries a *mirror* of each preset: the
 * Light `:root` block and the Dark `:root[data-theme='dark']` block. Two
 * copies of 48 values is exactly the kind of thing that drifts silently, so
 * this guard compares both blocks against `resolveThemeVariables()` and fails
 * on a value that moved, a token that is missing, or a token nobody reads.
 *
 * The second guard keeps the boot script honest: it reads the same storage
 * keys the settings store does, including the keys older builds wrote.
 *
 * `vitest.config.ts` runs Node only, so both sides are read as text. Same
 * technique as `src/lib/styles/type-ramp.spec.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveThemeVariables, ThemeNames, type ThemeName } from './index';

const read = (relative: string): string =>
	readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');

const CSS = read('lib/styles/theme.css');
const APP_HTML = read('app.html');

/** The text of the block whose opening brace follows `marker`. */
function blockAfter(marker: string): string {
	const at = CSS.indexOf(marker);
	expect(at, `theme.css has no "${marker}"`).toBeGreaterThan(-1);
	const open = CSS.indexOf('{', at);
	let depth = 0;
	for (let index = open; index < CSS.length; index += 1) {
		if (CSS[index] === '{') depth += 1;
		if (CSS[index] === '}') {
			depth -= 1;
			if (depth === 0) return CSS.slice(open + 1, index);
		}
	}
	throw new Error(`the block after "${marker}" is never closed`);
}

/** Every custom property the block declares, last declaration winning. */
function declarations(block: string): Map<string, string> {
	const found = new Map<string, string>();
	for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
		found.set(match[1], match[2].replace(/\s+/g, ' ').trim());
	}
	return found;
}

/** Follow `var(--x)` aliases inside the same block. */
function resolve(value: string, declared: Map<string, string>): string {
	const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value);
	if (!alias) return value.toLowerCase();
	const inner = declared.get(alias[1]);
	if (inner === undefined) throw new Error(`alias to undeclared ${alias[1]}`);
	return resolve(inner, declared);
}

function checkMirror(marker: string, theme: ThemeName, exact: boolean): void {
	const block = blockAfter(marker);
	const declared = declarations(block);
	const expected = resolveThemeVariables(theme);

	// The Light block also carries the type ramp, geometry and motion tokens
	// (`theme.css` keeps them together), so only Dark can claim to be the theme
	// alone; both are held value-for-value below.
	if (exact) {
		it(`${theme}: declares exactly the preset's tokens`, () => {
			expect([...declared.keys()].sort()).toEqual(Object.keys(expected).sort());
		});
	}

	it(`${theme}: every token carries the preset's value`, () => {
		for (const [property, value] of Object.entries(expected)) {
			expect(declared.has(property), `${property} is missing`).toBe(true);
			expect(resolve(declared.get(property) ?? '', declared), property).toBe(value.toLowerCase());
		}
	});
}

describe('the Light mirror in theme.css', () => {
	checkMirror('mirror of the Light preset', ThemeNames.LIGHT, false);

	it('asks for the Light native controls', () => {
		expect(blockAfter('mirror of the Light preset')).toMatch(/color-scheme:\s*light;/);
	});
});

describe('the Dark mirror in theme.css', () => {
	checkMirror('mirror of the Dark preset', ThemeNames.DARK, true);

	it('is scoped to data-theme, so it can never win over an inline Light', () => {
		expect(CSS).toMatch(/:root\[data-theme='dark'\]\s*\{/);
	});

	it('asks for the Dark native controls', () => {
		expect(blockAfter('mirror of the Dark preset')).toMatch(/color-scheme:\s*dark;/);
	});
});

describe('the boot script in app.html', () => {
	/** The storage keys `src/lib/stores/settings.ts` writes and migrates. */
	function themeStorageKeys(): string[] {
		const settings = read('lib/stores/settings.ts');
		const key = /const THEME_STORAGE_KEY = '([^']+)'/.exec(settings)?.[1];
		const legacy = /migrateStorageKey\(THEME_STORAGE_KEY, \[([^\]]+)\]/.exec(settings)?.[1];
		const legacyKeys = [...(legacy ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1]);
		return [key ?? '', ...legacyKeys];
	}

	it('reads every key the settings store persists the theme under', () => {
		const keys = themeStorageKeys();
		expect(keys.length).toBeGreaterThan(1);
		for (const key of keys) expect(APP_HTML, key).toContain(`'${key}'`);
	});

	it('recognises the stored theme names the picker offers', () => {
		// Light is the branch nothing has to match: the fallback block is Light.
		for (const name of [ThemeNames.DARK, ThemeNames.SYSTEM]) {
			expect(APP_HTML, name).toContain(`'${name}'`);
		}
	});

	it('runs in <head>, after the stylesheet and before the app markup', () => {
		const script = APP_HTML.indexOf('documentElement.dataset.theme');
		expect(script).toBeGreaterThan(APP_HTML.indexOf('%sveltekit.head%'));
		expect(script).toBeLessThan(APP_HTML.indexOf('%sveltekit.body%'));
	});
});
