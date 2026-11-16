/**
 * The select trigger's chevron sits on the box's far edge.
 *
 * Reported from the screen: in catch-up's Sort and Group controls the down
 * arrow hugged the value ("Date ⌄") instead of closing the box on the right,
 * so a row of selects looked ragged and the trigger read as text plus an icon.
 * The trigger is an `inline-flex` with a fixed gap and an 11rem floor, so only
 * an auto margin on the chevron moves it to the end; this pins that.
 *
 * `vitest.config.ts` runs Node only, so this reads the component's source.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, '../components/SelectMenu.svelte'), 'utf-8');

function block(selector: string): string {
	const start = source.indexOf(`${selector} {`);
	expect(start, `${selector} rule exists`).toBeGreaterThan(-1);
	return source.slice(start, source.indexOf('}', start));
}

describe('SelectMenu chevron', () => {
	it('is pushed to the trigger end by an auto inline-start margin', () => {
		expect(block('\t.chevron')).toMatch(/margin-left:\s*auto/);
	});

	it('sits last in the trigger, after the value', () => {
		const trigger = source.slice(source.indexOf('class="select-trigger"'));
		expect(trigger.indexOf('select-value')).toBeLessThan(trigger.indexOf('chevron'));
	});
});
