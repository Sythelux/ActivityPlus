import { describe, expect, it } from 'vitest';
import {
	initialWindow,
	listIdOfScope,
	parseRememberedSteps,
	scopeOfPath,
	stepOfWindow,
	windowForStep,
	windowSteps
} from './scope';

describe('scopeOfPath', () => {
	it('maps the stream routes to scopes', () => {
		expect(scopeOfPath('/')).toBe('home');
		expect(scopeOfPath('/local')).toBe('local');
		expect(scopeOfPath('/public/')).toBe('public');
		expect(scopeOfPath('/lists/42')).toBe('list:42');
		expect(scopeOfPath('/lists/a%20b')).toBe('list:a b');
	});
	it('has no scope where there is no stream', () => {
		expect(scopeOfPath('/lists')).toBeNull();
		expect(scopeOfPath('/lists/42/manage')).toBeNull();
		expect(scopeOfPath('/explore')).toBeNull();
	});
	it('names the list of a list scope only', () => {
		expect(listIdOfScope('list:42')).toBe('42');
		expect(listIdOfScope('home')).toBeNull();
	});
});

describe('the three steps', () => {
	it('are 1h, the configured middle, 12h', () => {
		expect(windowSteps(6)).toEqual(['1h', '6h', '12h']);
		expect(windowSteps(8)).toEqual(['1h', '8h', '12h']);
		expect(windowForStep('mid', 3)).toBe('3h');
	});
	it('find the step of a window, first match winning on equal steps', () => {
		expect(stepOfWindow('8h', 8)).toBe('mid');
		expect(stepOfWindow('12h', 12)).toBe('high');
		expect(stepOfWindow('1h', 1)).toBe('low');
		expect(stepOfWindow('5h', 8)).toBeNull();
	});
});

describe('remembered steps', () => {
	it('parses a map and drops anything malformed', () => {
		expect(parseRememberedSteps(null)).toEqual({});
		expect(parseRememberedSteps('nope')).toEqual({});
		expect(parseRememberedSteps('[1]')).toEqual({});
		expect(parseRememberedSteps('{"home":"high","local":"x","list:1":"low"}')).toEqual({
			home: 'high',
			'list:1': 'low'
		});
	});
	it('opens a scope on its own step, else the middle, following the setting', () => {
		const memory = { home: 'high', 'list:1': 'low', 'list:2': 'mid' } as const;
		expect(initialWindow(memory, 'home', 8)).toBe('12h');
		expect(initialWindow(memory, 'list:1', 8)).toBe('1h');
		expect(initialWindow(memory, 'list:2', 8)).toBe('8h');
		expect(initialWindow(memory, 'list:3', 8)).toBe('8h');
		expect(initialWindow(memory, 'public', 6)).toBe('6h');
	});
});
