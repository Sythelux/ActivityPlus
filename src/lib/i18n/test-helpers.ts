/**
 * Minimal vitest-compatible shim so specs type-check under `pnpm check`
 * before Vitest lands (see AGENTS.md: the test runner is a later porting
 * pass). When Vitest is added, switch the spec imports to `vitest` and
 * delete this file. Implementations are deliberately small but real.
 */

export interface Expectation {
	toBe(expected: unknown): void;
	toContain(expected: unknown): void;
	toThrow(expected?: unknown): void;
}

export function expect(actual: unknown): Expectation {
	return {
		toBe(expected: unknown): void {
			if (actual !== expected) {
				throw new Error(`expected ${String(actual)} to be ${String(expected)}`);
			}
		},
		toContain(expected: unknown): void {
			const container = actual as { includes?(item: unknown): boolean };
			if (!container || typeof container.includes !== 'function' || !container.includes(expected)) {
				throw new Error(`expected ${String(actual)} to contain ${String(expected)}`);
			}
		},
		toThrow(expected?: unknown): void {
			let threw = false;
			let message: unknown;
			try {
				(actual as () => unknown)();
			} catch (err) {
				threw = true;
				message = err instanceof Error ? err.message : err;
			}
			if (!threw) throw new Error('expected function to throw');
			if (expected !== undefined && message !== expected) {
				throw new Error(`expected throw message ${String(message)} to be ${String(expected)}`);
			}
		}
	};
}

type TestFn = () => void | Promise<void>;

export function describe(_name: string, fn: () => void): void {
	fn();
}

export function it(_name: string, fn: TestFn): void {
	void fn();
}