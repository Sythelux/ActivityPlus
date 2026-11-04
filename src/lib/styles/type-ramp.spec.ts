/**
 * The type ramp and the icon ladder.
 *
 * The contract, not the markup: **seven type roles and six icon steps are
 * declared once in the shared style layer, ordered and unique, and no component
 * declares a literal pixel size of its own.** That is the whole guard. It says
 * nothing about which component uses which role (that is a rendered judgement)
 * and nothing about Svelte internals.
 *
 * `vitest.config.ts` runs Node only, so this reads the sources as text. Same
 * technique and same narrowness as `area-filter.spec.ts`; the prior art for a
 * pure suite is `src/lib/i18n/messages.spec.ts`.
 *
 * Why the pixel check and not a rem check: the defect this guard exists for was
 * twenty pixel sizes invented in seventy components. A rem literal still
 * follows the reader's font size, so it is not the defect; a px one is.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The shared style layer: the one place a type size may be declared. */
const STYLE_LAYER = 'lib/styles/theme.css';

/** The seven roles, largest to smallest. Order is part of the contract. */
const TYPE_ROLES = ['display', 'title', 'section', 'button', 'body', 'small', 'meta'] as const;

/** The six icon steps, smallest to largest. A separate axis from type. */
const ICON_STEPS = ['inline', 'nav', 'standard', 'feature', 'hero', 'empty'] as const;

/**
 * The shapes a component can write a literal pixel type size in.
 *
 * Two alternatives, because there are two ways to say it: a `font-size` /
 * `line-height` declaration (in a `<style>` block, in an inline `style`
 * attribute, under `!important`, all the same to this pattern), and the `font:`
 * shorthand, which sets both at once and was the hole in the first version of
 * this guard. `font-family` and `font-weight` are untouched: after `font` comes
 * `-`, not `:`.
 *
 * The one shape it deliberately does not chase: a component that declares its
 * own `--local-size: 13px` and reads it from `font-size`. Banning a pixel
 * custom property outright would fail on `--masonry-gutter` and
 * `--search-control-height`, which are geometry and not type, so the guard would
 * trade a rare hole for a permanent false positive. `Scripts/type-pass/detect.mjs`
 * is the wider net there: it asks whether every declared value is explained by a
 * ramp token, whichever property it arrives through.
 */
const PIXEL_TYPE_LITERAL =
	/(?:\b(?:font-size|line-height)\s*:\s*|\bfont\s*:[^;{}]*?)(?<![-\w])[\d.]+px\b/g;

/** Every literal pixel type size in one source text, trimmed. */
function pixelTypeLiterals(source: string): string[] {
	return [...source.matchAll(PIXEL_TYPE_LITERAL)].map((match) => match[0].trim());
}

/** Every source file under `src/`, as paths relative to `src/`. */
function srcFiles(extension: string): string[] {
	return readdirSync(new URL('../../', import.meta.url), { recursive: true })
		.map((entry) => String(entry).split('\\').join('/').replace(/^\.\//, ''))
		.filter((entry) => entry.endsWith(extension));
}

function read(relative: string): string {
	return readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

/** Every `--token: value` declaration in the style layer, last declaration wins. */
function declaredTokens(): Map<string, string> {
	const tokens = new Map<string, string>();
	for (const match of read(STYLE_LAYER).matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
		tokens.set(match[1], match[2].trim());
	}
	return tokens;
}

/** A length token's value in px-equivalents, so rem and px can be ordered together. */
function inPx(value: string, name: string): number {
	const rem = /^([\d.]+)rem$/.exec(value);
	if (rem) return Number(rem[1]) * 16;
	const px = /^([\d.]+)px$/.exec(value);
	if (px) return Number(px[1]);
	throw new Error(`${name} is "${value}", not a plain rem or px length`);
}

describe('the seven type roles', () => {
	const tokens = declaredTokens();

	it('declares a size and a leading for every role, and no eighth role', () => {
		for (const role of TYPE_ROLES) {
			expect(tokens.has(`--type-${role}-size`), `--type-${role}-size`).toBe(true);
			expect(tokens.has(`--type-${role}-leading`), `--type-${role}-leading`).toBe(true);
		}
		const declared = [...tokens.keys()]
			.filter((name) => /^--type-[a-z0-9-]+-size$/.test(name))
			.map((name) => name.slice('--type-'.length, -'-size'.length))
			.sort();
		expect(declared).toEqual([...TYPE_ROLES].sort());
	});

	it('keeps every role size distinct, so no two roles are the same step', () => {
		const sizes = TYPE_ROLES.map((role) => inPx(tokens.get(`--type-${role}-size`)!, role));
		expect(new Set(sizes).size).toBe(TYPE_ROLES.length);
	});

	it('orders the roles strictly from display down to meta', () => {
		const sizes = TYPE_ROLES.map((role) => inPx(tokens.get(`--type-${role}-size`)!, role));
		for (let i = 1; i < sizes.length; i++) {
			expect(sizes[i], `${TYPE_ROLES[i]} below ${TYPE_ROLES[i - 1]}`).toBeLessThan(sizes[i - 1]);
		}
	});
});

describe('the six icon steps', () => {
	const tokens = declaredTokens();

	it('declares every step, and no seventh step', () => {
		for (const step of ICON_STEPS) {
			expect(tokens.has(`--icon-${step}`), `--icon-${step}`).toBe(true);
		}
		const declared = [...tokens.keys()]
			.filter((name) => /^--icon-[a-z0-9-]+$/.test(name))
			.map((name) => name.slice('--icon-'.length))
			.sort();
		expect(declared).toEqual([...ICON_STEPS].sort());
	});

	it('orders the ladder strictly from inline up to empty', () => {
		const sizes = ICON_STEPS.map((step) => inPx(tokens.get(`--icon-${step}`)!, step));
		expect(new Set(sizes).size).toBe(ICON_STEPS.length);
		for (let i = 1; i < sizes.length; i++) {
			expect(sizes[i], `${ICON_STEPS[i]} above ${ICON_STEPS[i - 1]}`).toBeGreaterThan(sizes[i - 1]);
		}
	});

	it('never shares a name with a type role, because size and glyph are two axes', () => {
		for (const name of tokens.keys()) {
			expect(/^--type-icon|^--icon-(display|title|section|button|body|small|meta)$/.test(name), name).toBe(false);
		}
	});
});

describe('components read the ramp', () => {
	const tokens = declaredTokens();

	it('resolves every ramp token a component references', () => {
		const unresolved: string[] = [];
		for (const file of srcFiles('.svelte')) {
			const source = read(file);
			for (const match of source.matchAll(/var\(\s*(--(?:type|icon)-[a-z0-9-]+)/g)) {
				if (!tokens.has(match[1])) unresolved.push(`${file}: ${match[1]}`);
			}
		}
		expect(unresolved).toEqual([]);
	});

	it('declares no literal pixel font-size or line-height outside the style layer', () => {
		const literals: string[] = [];
		for (const file of srcFiles('.svelte')) {
			for (const literal of pixelTypeLiterals(read(file))) {
				literals.push(`${file}: ${literal}`);
			}
		}
		expect(literals, 'declare the size in the style layer and read a token').toEqual([]);
	});
});

/**
 * The guard's own contract, pinned.
 *
 * A source-reading guard is only worth what it catches, and the first version
 * of this one had two holes: the `font:` shorthand and a size laundered through
 * a component custom property. One is closed, the other is documented above as
 * out of reach, and both are written down here so a future "simplification"
 * back to a single `font-size` pattern fails instead of quietly reopening a
 * hole. Probes are the shapes a reviewer would try.
 */
describe('the pixel-size guard', () => {
	it('catches a declaration in a style block, an inline attribute and !important', () => {
		expect(pixelTypeLiterals('.x {\n\tfont-size: 13px;\n}')).toEqual(['font-size: 13px']);
		expect(pixelTypeLiterals('<p style="font-size:13px">')).toEqual(['font-size:13px']);
		expect(pixelTypeLiterals('.x { line-height: 20px !important; }')).toEqual(['line-height: 20px']);
	});

	it('catches the font shorthand, which sets size and leading at once', () => {
		expect(pixelTypeLiterals('.x { font: 13px/1.2 var(--font-family); }')).toEqual(['font: 13px']);
		expect(pixelTypeLiterals('.x { font: 600 14px/1.25rem system-ui; }')).toEqual(['font: 600 14px']);
	});

	it('leaves a token, a rem size and the other font properties alone', () => {
		expect(pixelTypeLiterals('.x { font-size: var(--type-body-size); }')).toEqual([]);
		expect(pixelTypeLiterals('.x { font-size: 0.8125rem; line-height: 1.4; }')).toEqual([]);
		expect(pixelTypeLiterals('.x { font-family: Roboto, sans-serif; font-weight: 600; }')).toEqual([]);
		expect(pixelTypeLiterals('.x { font: 1.4rem/1.4 var(--font-family); }')).toEqual([]);
	});

	it('misses a size laundered through a component custom property, by design', () => {
		// The documented limit: `--local-size` is not a type property, so this
		// pattern cannot tell it from `--masonry-gutter`. `detect.mjs` covers it.
		expect(pixelTypeLiterals('.x { --local-size: 13px; font-size: var(--local-size); }')).toEqual([]);
	});
});
