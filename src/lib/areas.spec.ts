/**
 * Area colour roles.
 *
 * The decision this guards: one hue per area, and it applies to both surfaces,
 * the Topbar's destination item and the Menubar's active tab, so the area you
 * are in reads the same in the bar and in the menu. The failure mode is a
 * second spelling of the same idea: an area with two hues, an area with none
 * (falling back to `--primary`), a hue written as a literal in a component, or a
 * Dark ink borrowed from the Light fill and unreadable on the Dark bar. None of
 * those can be caught by rendering here (the runner is Node-only), but all of
 * them are facts about these files.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREA_COLOURS, areaInkStyle, type AreaId } from './areas';
import { areaFor, WAFFLE_ONLY_AREAS } from './navigation';
import { DARK_COLORS, LIGHT_COLORS } from './themes/presets';
import { resolveThemeVariables } from './themes';

const AREA_IDS: AreaId[] = [
	'home',
	'profile',
	'explore',
	'events',
	'groups',
	'people',
	'notifications',
	'whats-hot',
	'gatherings',
	'places',
	'settings'
];

/** Both bar surfaces, per theme: the active mark has to read on each. */
const BARS = {
	Light: [LIGHT_COLORS.topbarBackground, LIGHT_COLORS.menubarBackground],
	Dark: [DARK_COLORS.topbarBackground, DARK_COLORS.menubarBackground]
};

function luminance(hex: string): number {
	const [r, g, b] = [0, 2, 4].map((i) => {
		const c = parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
	return (hi + 0.05) / (lo + 0.05);
}

function component(name: string): string {
	return readFileSync(new URL(`./components/${name}`, import.meta.url), 'utf8');
}

/**
 * The background a Topbar rule paints for `selector`, resolved to a hex for
 * `theme`. Read out of the component instead of assumed, so a hover fill that
 * comes back is measured rather than excused: `transparent` (or no declaration
 * at all) means the bar underneath shows through, that is `--topbar-bg`, the
 * same surface the rest state was already measured on.
 */
function ruleBackground(name: string, selector: string, theme: 'Light' | 'Dark'): string {
	const source = component(name).replace(/\/\*[\s\S]*?\*\//g, '');
	const blocks = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) =>
		selectors.split(',').some((part) => part.trim() === selector)
	);
	const declared = blocks
		.at(-1)?.[2]
		.match(/background(?:-color)?:\s*([^;]+);/)?.[1]
		.trim();
	const colors = theme === 'Light' ? LIGHT_COLORS : DARK_COLORS;
	if (!declared || declared === 'transparent') return colors.topbarBackground;
	const token = declared.match(/^var\((--[a-z-]+)\b/)?.[1];
	expect(token, `${name} ${selector} background (${declared})`).toMatch(/^--[a-z-]+$/);
	return resolveThemeVariables(theme)[token!];
}

const themeCss = () => readFileSync(new URL('./styles/theme.css', import.meta.url), 'utf8');

describe('areaFor', () => {
	it('gives every permanent destination its own area', () => {
		expect(areaFor('/')).toBe('home');
		expect(areaFor('/local')).toBe('home');
		expect(areaFor('/public')).toBe('home');
		expect(areaFor('/accounts/a%40b.example')).toBe('profile');
		expect(areaFor('/accounts/a%40b.example/posts')).toBe('profile');
		expect(areaFor('/explore')).toBe('explore');
		expect(areaFor('/explore/tags')).toBe('explore');
		// The selected tag is part of Explore, so it wears Explore's hue.
		expect(areaFor('/explore/tags/fursuit')).toBe('explore');
		expect(areaFor('/explore/links')).toBe('explore');
		expect(areaFor('/events')).toBe('events');
		expect(areaFor('/events/past')).toBe('events');
		expect(areaFor('/groups')).toBe('groups');
		expect(areaFor('/groups/server/a.example')).toBe('groups');
	});

	it('resolves a Waffle-only area from its own descriptor', () => {
		for (const area of WAFFLE_ONLY_AREAS) {
			expect(areaFor(area.base), area.base).toBe(area.area);
			expect(areaFor(`${area.base}/child`), area.base).toBe(area.area);
		}
		// Admin shares the Settings hue: the approved neutral family, not a
		// twelfth colour invented to keep them apart.
		expect(areaFor('/admin')).toBe('settings');
	});

	it('gives the two Explore slices their own hue, and Lists the Places red', () => {
		// Explore › Hot is a Waffle tile and an area in its own right, so the
		// Explore destination and the Hot tab both read What's Hot purple there.
		expect(areaFor('/explore/hot')).toBe('whats-hot');
		expect(areaFor('/explore/suggestions')).toBe('people');
		// Lists is the home tab set and the Places red at once (approved
		// palette: one red for both), so it wins over the home fallback.
		expect(areaFor('/lists')).toBe('places');
		expect(areaFor('/lists/42')).toBe('places');
	});

	it('leaves an area-less route on the global active role', () => {
		for (const path of ['/search', '/statuses/123', '/tags/history', '/login', '/notificationsplus']) {
			expect(areaFor(path), path).toBeNull();
		}
	});

	it('never matches an unrelated prefix', () => {
		for (const path of ['/groupshow', '/settingsplus', '/listing', '/eventside', '/accountsx']) {
			expect(areaFor(path), path).toBeNull();
		}
	});
});

describe('the area colour map', () => {
	it('names one hue per area, with both tones', () => {
		expect(Object.keys(AREA_COLOURS).sort()).toEqual([...AREA_IDS].sort());
		for (const id of AREA_IDS) {
			const { fill, ink } = AREA_COLOURS[id];
			expect(fill, id).toMatch(/^--area-[a-z-]+$/);
			expect(ink, id).toBe(`${fill}-ink`);
		}
		// No area borrows another area's hue: one entry per area, all distinct.
		expect(new Set(AREA_IDS.map((id) => AREA_COLOURS[id].fill)).size).toBe(AREA_IDS.length);
	});

	it('resolves both tones for every area in both presets', () => {
		for (const [name, colors] of Object.entries({ Light: LIGHT_COLORS, Dark: DARK_COLORS })) {
			for (const id of AREA_IDS) {
				const { fill, ink } = colors.areas[id];
				expect(fill, `${name} ${id}`).toMatch(/^#[0-9a-f]{6}$/);
				expect(ink, `${name} ${id}`).toMatch(/^#[0-9a-f]{6}$/);
			}
			const variables = resolveThemeVariables(name as 'Light' | 'Dark');
			for (const id of AREA_IDS) {
				expect(variables[AREA_COLOURS[id].fill], `${name} ${id}`).toBe(colors.areas[id].fill);
				expect(variables[AREA_COLOURS[id].ink], `${name} ${id}`).toBe(colors.areas[id].ink);
			}
		}
	});

	it('mirrors every token in the pre-hydration fallback', () => {
		// The `:root` block in theme.css is the Light preset: a token that exists
		// in one and not the other renders as an inherited colour before JS runs.
		const css = themeCss();
		for (const id of AREA_IDS) {
			for (const token of Object.values(AREA_COLOURS[id])) {
				expect(css, token).toContain(`${token}:`);
			}
		}
	});

	it('reads on both bars, in both themes', () => {
		// The label is `--type-button-size` (14px), so the 4.5:1 normal-text
		// threshold applies rather than the 3:1 large-text one.
		for (const [name, colors] of Object.entries({ Light: LIGHT_COLORS, Dark: DARK_COLORS })) {
			for (const id of AREA_IDS) {
				for (const surface of BARS[name as 'Light' | 'Dark']) {
					const ratio = contrast(colors.areas[id].ink, surface);
					expect(ratio, `${name} ${id} on ${surface}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
	});

	it('keeps the hover fill on the destinations you are not on', () => {
		// The fill is a real affordance there, and every inactive label is
		// `--secondary-text`, which clears it. Removing it wholesale would be the
		// opposite mistake from painting it under the active ink.
		for (const [name, colors] of Object.entries({ Light: LIGHT_COLORS, Dark: DARK_COLORS })) {
			expect(ruleBackground('Topbar.svelte', '.nav-link:hover', name as 'Light' | 'Dark'), name).toBe(
				colors.surfaceHover
			);
			expect(contrast(colors.secondaryText, colors.surfaceHover), name).toBeGreaterThanOrEqual(4.5);
		}
	});

	it('leaves no fill under the active ink on hover', () => {
		// Hovering the page you are already on is not an affordance, and the Dark
		// What's Hot and Profile inks cannot carry one: they measured 4.35:1 and
		// 4.39:1 on `--surface-hover` before this rule existed. The active
		// destination therefore keeps the bar's own background, and the harness
		// above reads that surface back out of the component, so a reintroduced
		// fill fails here instead of shipping.
		for (const [name, colors] of Object.entries({ Light: LIGHT_COLORS, Dark: DARK_COLORS })) {
			const surface = ruleBackground('Topbar.svelte', '.nav-link.active:hover', name as 'Light' | 'Dark');
			expect(surface, name).toBe(colors.topbarBackground);
			for (const id of AREA_IDS) {
				const ratio = contrast(colors.areas[id].ink, surface);
				expect(ratio, `${name} ${id} on the active hover (${surface})`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	it('keeps the fill legible under its white label', () => {
		for (const [name, colors] of Object.entries({ Light: LIGHT_COLORS, Dark: DARK_COLORS })) {
			for (const id of AREA_IDS) {
				expect(contrast(colors.areas[id].fill, colors.areaOnFill), `${name} ${id}`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	it('gives Dark its own ink instead of borrowing the Light fill', () => {
		// Light can share one tone because every fill clears the bar on its own;
		// Dark cannot (its fills sit near 3:1 there), so the two must differ.
		const shared = AREA_IDS.filter((id) => LIGHT_COLORS.areas[id].ink !== LIGHT_COLORS.areas[id].fill);
		expect(shared).toEqual([]);
		expect(AREA_IDS.filter((id) => DARK_COLORS.areas[id].ink !== DARK_COLORS.areas[id].fill)).toHaveLength(
			AREA_IDS.length
		);
	});

	it('declares the current area once, with the global role as fallback', () => {
		expect(areaInkStyle('whats-hot')).toBe('--area-current-ink: var(--area-whats-hot-ink);');
		expect(areaInkStyle(null)).toBe('');
		for (const name of ['Topbar.svelte', 'Menubar.svelte']) {
			const source = component(name);
			// Both bars resolve the same URL through the same map, and both draw
			// the mark through the one custom property.
			expect(source, name).toContain('areaFor(');
			expect(source, name).toContain('areaInkStyle(');
			expect(source, name).toContain('var(--area-current-ink, var(--primary))');
			// No bar redefines an area token with a literal: the value lives in the
			// preset, the name in `$lib/areas`.
			expect(source, name).not.toMatch(/--area-[a-z-]+:\s*#/);
		}
	});

	it('keeps the Waffle chooser on the same tokens', () => {
		// The Waffle is the chooser: every area it lists shows that area's fill
		// swatch, the same family the bars draw the current one in.
		const waffle = component('WaffleMenu.svelte');
		for (const id of ['people', 'groups', 'notifications', 'whats-hot', 'gatherings', 'places', 'settings'] as AreaId[]) {
			expect(waffle, id).toContain(`var(${AREA_COLOURS[id].fill})`);
		}
	});
});
