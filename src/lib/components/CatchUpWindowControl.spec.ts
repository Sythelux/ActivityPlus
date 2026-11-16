import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/lib/components/CatchUpWindowControl.svelte', 'utf8');

describe('CatchUpWindowControl (structural)', () => {
	it('is a radiogroup of radios with roving tabindex and arrow keys', () => {
		expect(src).toContain('role="radiogroup"');
		expect(src).toContain('role="radio"');
		expect(src).toContain('aria-checked');
		expect(src).toContain('tabindex=');
		for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) expect(src).toContain(key);
	});
	it('says plainly that the shape is borrowed and the meaning is how far back', () => {
		expect(src).toMatch(/2013 per-circle volume control/);
		expect(src).toMatch(/how far back/);
	});
	it('keeps the inline-tab language: 3px primary underline on the checked step', () => {
		expect(src).toMatch(/aria-checked='true'\][^}]*border-bottom-color: var\(--primary\)/);
	});
	it('uses tokens only', () => {
		expect(src).not.toMatch(/:\s*#[0-9a-fA-F]{3,8}\b/);
	});
});
