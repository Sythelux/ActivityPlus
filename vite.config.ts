import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	define: {
		// Short commit hash of a develop image (see Containerfile); empty for
		// releases and local builds, which then show the bare version.
		__BUILD_COMMIT__: JSON.stringify(process.env.BUILD_COMMIT ?? '')
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// The Node adapter makes this a stateless server: it serves the client
			// app and the `/config.json` deployment-config endpoint. SSR is off in
			// the root layout; here it only hosts the shell, assets and config.
			adapter: adapter()
		})
	]
});
