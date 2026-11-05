/**
 * The clear-all control is legible.
 *
 * Reported from the screen: the "Clear all" trigger rendered as a blank red
 * rectangle. The label was there, painted `--error` on a `--error` fill. Two
 * rules did it between them, `.btn.danger` (0,2,0) supplied the fill and
 * `.btn.trigger.danger` (0,3,0) overrode only the ink, so a rule that reads a
 * single block would not have seen it, and the defect shipped with the logic
 * proven and the paint never looked at.
 *
 * `vitest.config.ts` runs Node only, so this reads the component's source and
 * resolves the two buttons' declarations the way the cascade would. It pins the
 * shape of the fix rather than one value: the trigger's ink and fill may not be
 * the same token, the trigger resolves to no fill, and the confirm button stays
 * the filled red one. The probe at the end holds the pre-fix CSS, so the guard
 * has to fail on the source that actually shipped.
 *
 * Keep this narrow. It guards one component's two buttons; it is not a CSS
 * engine and not a linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const COMPONENT = 'NotificationClearAll.svelte';

function source(): string {
	return readFileSync(new URL(`../components/${COMPONENT}`, import.meta.url), 'utf8');
}

/** The component's local `<style>` block, without the tag. */
function styleBlock(markup: string): string {
	return /<style[^>]*>([\s\S]*?)<\/style>/.exec(markup)?.[1] ?? '';
}

interface Rule {
	selector: string;
	declarations: Record<string, string>;
}

/** One rule body as `property → value` pairs. */
function declarations(body: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const match of body.matchAll(/([a-z-]+)\s*:\s*([^;]+);/g)) {
		out[match[1]] = match[2].trim();
	}
	return out;
}

/** Every rule in a stylesheet, in source order. At-rules do not apply here. */
function rules(css: string): Rule[] {
	const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, '');
	return [...uncommented.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.map(([, selector, body]) => ({ selector: selector.trim(), declarations: declarations(body) }))
		.filter((rule) => !rule.selector.startsWith('@'));
}

/** Class selectors in a compound selector, or null when it is not one pure compound. */
function compounds(selector: string): string[] | null {
	const classes = selector.match(/\.[a-z0-9-]+/g);
	if (!classes || selector !== classes.join('')) return null;
	return classes.map((name) => name.slice(1));
}

/**
 * The declarations that win for an element carrying `classes`, at rest.
 *
 * Only class compounds (`.a.b`) apply: a pseudo-class is a state that is not
 * rest, and a combinator is a different element. The cascade is class count
 * first, source order second, enough for these buttons, and deliberately not
 * a browser.
 */
function computed(stylesheet: string, classes: string[]): Record<string, string> {
	const ordered = rules(stylesheet)
		.map((rule, index) => ({ rule, index }))
		.filter(({ rule }) => compounds(rule.selector)?.every((name) => classes.includes(name)))
		.sort(
			(a, b) =>
				compounds(a.rule.selector)!.length - compounds(b.rule.selector)!.length || a.index - b.index
		);

	const resolved: Record<string, string> = {};
	for (const { rule } of ordered) Object.assign(resolved, rule.declarations);
	return resolved;
}

/** The token a value is, when it is a bare `var(--token)`. */
function tokenOf(value: string | undefined): string | null {
	return /^var\((--[a-z0-9-]+)\)$/.exec(value?.trim() ?? '')?.[1] ?? null;
}

/** The shared token, when ink and fill resolve to the same one, the defect. */
function samePaintToken(styles: Record<string, string>): string | null {
	const fill = tokenOf(styles.background ?? styles['background-color']);
	const ink = tokenOf(styles.color);
	return fill !== null && fill === ink ? fill : null;
}

/** The class set a button carries, including every conditional `class:` directive. */
function buttonClasses(markup: string, staticClass: string): string[] {
	const wanted = staticClass.split(/\s+/);
	const tag = [...markup.matchAll(/<button\b[\s\S]*?>/g)]
		.map((match) => match[0])
		.find((candidate) => {
			const statics = /class="([^"]*)"/.exec(candidate)?.[1].split(/\s+/) ?? [];
			return wanted.every((name) => statics.includes(name));
		});
	if (!tag) throw new Error(`no <button class="${staticClass}"> in ${COMPONENT}`);
	const conditional = [...tag.matchAll(/class:([a-z0-9-]+)/g)].map((match) => match[1]);
	return [...(tag.match(/class="([^"]*)"/)?.[1].split(/\s+/) ?? []), ...conditional];
}

describe('the clear-all trigger is a text button', () => {
	const markup = source();
	const css = styleBlock(markup);
	const triggerClasses = buttonClasses(markup, 'btn trigger');

	it('never paints its label in the colour of its own fill', () => {
		expect(samePaintToken(computed(css, triggerClasses))).toBeNull();
	});

	it('carries no fill at rest, so the surface shows through', () => {
		const trigger = computed(css, triggerClasses);
		expect(trigger.background ?? trigger['background-color']).toBe('none');
	});

	it('keeps the filled modifier for the confirm button only', () => {
		// `.danger` means filled everywhere else (the confirm button, StatusCard's
		// menu); a text trigger must not borrow it, or the fill comes along.
		expect(triggerClasses).not.toContain('danger');
	});

	it('paints its ink from the theme: primary, and error when destructive', () => {
		expect(tokenOf(computed(css, ['btn', 'trigger']).color)).toBe('--primary');
		expect(tokenOf(computed(css, triggerClasses).color)).toBe('--error');
	});
});

describe('the confirm button stays the filled one', () => {
	const markup = source();
	const css = styleBlock(markup);
	const confirm = computed(css, buttonClasses(markup, 'btn danger'));

	it('keeps the red fill with alternate-text ink', () => {
		expect(tokenOf(confirm.background ?? confirm['background-color'])).toBe('--error');
		expect(tokenOf(confirm.color)).toBe('--alternate-text');
		expect(samePaintToken(confirm)).toBeNull();
	});
});

/**
 * The guard's own contract, pinned.
 *
 * This is the source that shipped broken, verbatim. If the resolver above ever
 * "simplifies" into reading one rule block at a time, this probe still finds no
 * collision and the guard goes quiet, so it is asserted here.
 */
describe('the same-paint guard', () => {
	const SHIPPED = `
		.btn { border: none; background: none; color: var(--secondary-text); }
		.btn.trigger { padding: 4px 0; color: var(--primary); }
		.btn.trigger.danger { color: var(--error); }
		.btn.danger { background: var(--error); color: var(--alternate-text); }
	`;

	it('catches the two-rule split that hid "Clear all"', () => {
		expect(samePaintToken(computed(SHIPPED, ['btn', 'trigger', 'danger']))).toBe('--error');
	});

	it('clears the same markup once the trigger stops borrowing the fill modifier', () => {
		const fixed = SHIPPED.replace('.btn.trigger.danger', '.btn.trigger.danger-text');
		expect(samePaintToken(computed(fixed, ['btn', 'trigger', 'danger-text']))).toBeNull();
		expect(computed(fixed, ['btn', 'trigger', 'danger-text']).background).toBe('none');
	});

	it('leaves the filled confirm button alone', () => {
		expect(samePaintToken(computed(SHIPPED, ['btn', 'danger']))).toBeNull();
	});
});
