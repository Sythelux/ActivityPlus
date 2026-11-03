/**
 * The catalogue, scoped to the kind a query narrowed to.
 *
 * "A clean query gets the catalogue scoped to its kind": `!person sam` must not
 * offer `has:media`, `before:` or the five other sigils. These are the pure
 * rules the sheet and the rail share, so both presentations scope identically.
 */
import { describe, expect, it } from 'vitest';
import { OPERATORS, SIGILS, operatorsForKinds, sigilsForKinds } from './operators';

describe('sigilsForKinds', () => {
	it('keeps the whole kind list when the query named none', () => {
		expect(sigilsForKinds([])).toEqual([...SIGILS]);
	});

	it('keeps only the kinds the query named', () => {
		expect(sigilsForKinds(['person']).map((sigil) => sigil.sigil)).toEqual(['!person']);
	});

	it('keeps catalogue order whatever order the query named', () => {
		expect(sigilsForKinds(['tag', 'person']).map((sigil) => sigil.kind)).toEqual(['person', 'tag']);
	});
});

describe('operatorsForKinds', () => {
	it('keeps the whole operator table when the query named no kind', () => {
		const groups = operatorsForKinds([]);
		expect(groups.flatMap((group) => group.operators)).toHaveLength(OPERATORS.length);
	});

	it('keeps the table when the query searched posts', () => {
		expect(operatorsForKinds(['post']).flatMap((group) => group.operators)).toHaveLength(
			OPERATORS.length
		);
	});

	it('drops the table for a query that asked for no posts at all', () => {
		expect(operatorsForKinds(['person'])).toEqual([]);
		expect(operatorsForKinds(['event', 'place'])).toEqual([]);
	});
});
