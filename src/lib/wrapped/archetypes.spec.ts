import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '$lib/i18n/locales';
import { translate } from '$lib/i18n';
import { ARCHETYPE_COLOR, resolveArchetype } from './archetypes';

describe('archetypes', () => {
	for (const value of ['lurker', 'booster', 'pollster', 'replier', 'oracle']) {
		it(`${value} resolves to a name and a line in every locale`, () => {
			const a = resolveArchetype(value);
			expect(a).not.toBeNull();
			for (const locale of SUPPORTED_LOCALES) {
				expect(translate(locale, a!.nameTag).length, `${locale} name`).toBeGreaterThan(0);
				expect(translate(locale, a!.descTag).length, `${locale} desc`).toBeGreaterThan(0);
			}
		});
	}
	it('yields nothing for an unknown or missing value', () => {
		for (const v of ['gardener', '', 'toString', '__proto__', undefined, null, 4]) expect(resolveArchetype(v)).toBeNull();
	});
	it('rings every archetype in an existing area colour token', () => {
		for (const c of Object.values(ARCHETYPE_COLOR)) expect(c).toMatch(/^var\(--area-[a-z-]+\)$/);
	});
});
