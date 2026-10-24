import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Node-only runner pass (spec: docs/Column-Layout-Spec.md §11). The SvelteKit
// Vite plugin, jsdom and component rendering are deliberately NOT wired here
// that is a separate, later decision.
//
// include is `*.spec.ts` only: the repo's `*.test.ts` files are manual
// harnesses (exported async functions, no framework imports), not vitest
// suites. They join the run after their own porting pass.
export default defineConfig({
	resolve: {
		alias: {
			$lib: fileURLToPath(new URL('./src/lib', import.meta.url))
		}
	},
	test: {
		environment: 'node',
		include: ['src/**/*.spec.ts']
	}
});
