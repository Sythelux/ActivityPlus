<script lang="ts">
	/**
	 * A small static map preview, built from plain XYZ raster tiles: no
	 * mapping library dependency (STYLE_GUIDE.md: don't add deps casually;
	 * this needs no panning/zooming, just "here's roughly where this is").
	 *
	 * **Click-to-load**: tiles reveal what you're looking at to the tile
	 * server, so nothing fetches until `revealed` is true, same pattern as
	 * the Jitsi/Owncast embeds (`docs/research/places-local.md` §3).
	 *
	 * Composes a fixed 3×3 grid of 256px tiles around the point (Web Mercator
	 * tile math, public-domain formulas, not any one app's invention) so the
	 * point can be centred in the visible window at its exact fractional
	 * position within its tile, not just snapped to a tile boundary. The
	 * inner 768×768 canvas is translated so the marker sits in the middle of
	 * the outer `width`×`height` viewport.
	 */
	let {
		latitude,
		longitude,
		tileTemplate,
		zoom = 16,
		width = 280,
		height = 160,
		label = ''
	}: {
		latitude: number;
		longitude: number;
		tileTemplate: string;
		zoom?: number;
		width?: number;
		height?: number;
		label?: string;
	} = $props();

	const TILE_SIZE = 256;

	let revealed = $state(false);

	function lngToTileX(lon: number, z: number): number {
		return ((lon + 180) / 360) * 2 ** z;
	}
	function latToTileY(lat: number, z: number): number {
		const rad = (lat * Math.PI) / 180;
		return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
	}

	const geometry = $derived.by(() => {
		const z = Math.round(Math.max(1, Math.min(19, zoom)));
		const exactX = lngToTileX(longitude, z);
		const exactY = latToTileY(latitude, z);
		const centerTileX = Math.floor(exactX);
		const centerTileY = Math.floor(exactY);
		const fracX = exactX - centerTileX;
		const fracY = exactY - centerTileY;
		// Marker position within the 3x3 (768x768) canvas: one full tile in
		// from the top-left (the center tile), plus its fractional offset.
		const markerX = TILE_SIZE + fracX * TILE_SIZE;
		const markerY = TILE_SIZE + fracY * TILE_SIZE;
		const n = 2 ** z;
		const tiles: Array<{ x: number; y: number; url: string; col: number; row: number }> = [];
		for (let row = -1; row <= 1; row++) {
			for (let col = -1; col <= 1; col++) {
				// Tile coordinates wrap horizontally at the antimeridian, never vertically.
				const tx = ((centerTileX + col) % n + n) % n;
				const ty = centerTileY + row;
				if (ty < 0 || ty >= n) continue;
				tiles.push({
					x: tx,
					y: ty,
					col,
					row,
					url: tileTemplate.replace('{z}', String(z)).replace('{x}', String(tx)).replace('{y}', String(ty))
				});
			}
		}
		return {
			tiles,
			canvasOffsetX: -(markerX - width / 2),
			canvasOffsetY: -(markerY - height / 2)
		};
	});
</script>

<div class="map-embed" style:width="{width}px" style:height="{height}px">
	{#if !revealed}
		<button
			type="button"
			class="reveal-btn"
			onclick={() => (revealed = true)}
			aria-label={label ? `Load map for ${label}` : 'Load map'}
		>
			<span class="material-symbols-outlined reveal-icon" aria-hidden="true">map</span>
			<span class="reveal-label">Click to load map</span>
		</button>
	{:else}
		<div class="canvas" style:transform="translate({geometry.canvasOffsetX}px, {geometry.canvasOffsetY}px)">
			{#each geometry.tiles as tile (`${tile.x}:${tile.y}`)}
				<img
					class="tile"
					src={tile.url}
					alt=""
					loading="lazy"
					style:left="{(tile.col + 1) * TILE_SIZE}px"
					style:top="{(tile.row + 1) * TILE_SIZE}px"
				/>
			{/each}
		</div>
		<span class="marker material-symbols-outlined" aria-hidden="true">location_on</span>
		<span class="attribution">© OpenStreetMap contributors</span>
	{/if}
</div>

<style>
	.map-embed {
		position: relative;
		overflow: hidden;
		border-radius: 2px;
		background: #e5e3e0;
	}
	.reveal-btn {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		border: none;
		background: #e5e3e0;
		cursor: pointer;
		color: var(--secondary-text);
		font-family: inherit;
	}
	.reveal-icon {
		font-size: var(--icon-feature);
	}
	.reveal-label {
		font-size: var(--type-small-size);
	}
	.canvas {
		position: absolute;
		top: 0;
		left: 0;
		width: 768px;
		height: 768px;
	}
	.tile {
		position: absolute;
		width: 256px;
		height: 256px;
		display: block;
	}
	.marker {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -100%);
		color: var(--area-places);
		font-size: var(--icon-hero);
		font-variation-settings: 'FILL' 1;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
		pointer-events: none;
	}
	.attribution {
		position: absolute;
		right: 4px;
		bottom: 2px;
		font-size: var(--type-meta-size);
		color: #1b1c1c;
		background: rgba(255, 255, 255, 0.7);
		padding: 0 3px;
		border-radius: 2px;
	}
</style>
