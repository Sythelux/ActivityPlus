import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// The Node adapter makes this a stateless server: it serves the client
			// app and the `/config.json` deployment-config endpoint. SSR is off in
			// the root layout, here it only hosts the shell, assets and config.
			adapter: adapter()
		})
	]
});
