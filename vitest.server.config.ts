import { defineConfig } from 'vitest/config';

// Server-response specs: they boot the BUILT adapter-node server (`build/`),
// so they run after `bun run build` via `bun run test:server`, never in the
// default Node-only suite (`vitest.config.ts`).
export default defineConfig({
	test: {
		environment: 'node',
		include: ['tests/server/**/*.spec.ts'],
		testTimeout: 30_000,
		hookTimeout: 30_000
	}
});
