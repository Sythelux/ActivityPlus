# STYLE_GUIDE.md

> Generated from analysis of this repository. Update as the codebase evolves.

## Languages & Structure
- **TypeScript + Svelte 5 + SvelteKit 2** (`src/lib`, `src/routes`): primary. Entry `src/routes/+layout.svelte`, components `src/lib/components`, stores `src/lib/stores`, i18n `src/lib/i18n`, API facades `src/lib/api`.
- **Python harness** (`Scripts/`): video → frames pipeline (`extract_frames.py`, `score_parity.py`, `classify_frames.py`), not shipped, gitignored output `Scripts/.out/`.
- **Mocks** (`Ref/mocks/stream|profile|lists|explore|thread` + `Ref/2013-the old network reconstructed`): throwaway HTML/CSS using Tailwind CDN, `Roboto Flex` + `Material Symbols Outlined`, canonical `1600x1285` screenshots. Gitignored `Ref/`.
- Build: Vite 8 via bun: `bun run check` (`svelte-check`), `bun run build`.

## Code Conventions
- **Indentation:** tabs in TS/Svelte (the SvelteKit default the whole `src/` tree uses), 4 spaces Python. `.editorconfig` still says 2 spaces: an open mismatch; follow the file you're editing.
- **Naming:** `camelCase` vars/fns, `PascalCase` components (`Topbar.svelte`), `snake_case` Python files. Routes are file-based `+page.svelte`, `+layout.svelte`. Mock files are `index.html` per feature.
- **Comments & docs:** Short JSDoc for API facades, `README.md` next to mocks (`Ref/mocks/stream/README.md` is sidecar for mappings, not code comments). No TODO spam.
- **Error handling:** API facades throw with `insufficient_scope` / `not found` strings, UI shows `status-hint` or grey `opacity-40` disabled state, not exceptions.
- **File layout:** `$lib` alias for shared code, `static/` for fonts. `src.bak/` was the Vue 2.7 reference and has been **removed** now the port is complete (history only).
- **Inconsistency:** `Ref/mocks` uses Tailwind CDN (production would use PostCSS), but intentional for throwaway mocks.

## Architecture & Design Patterns

### Known patterns in use
- **Facade**: `src/lib/api/index.ts` + `groups.ts` + `detect.ts` hide `megalodon` + raw `fetch` (WebFinger, Group actor) behind `createClient`, `resolveGroupAcct`, `followAccount`. Verified: no `megalodon` groups API, so Group is Account primitive.
- **Adapter**: `detect.ts` (`guessFromVersionString`) adapts Mastodon/Pleroma/Pixelfed/GTS/Mobilizon/BookWyrm differences to uniform `getAdminSNS()` etc.
- **Observer / Store**: Svelte `writable` stores (`auth.ts`) with `$state` runes, `Topbar` owns `waffleOpen/notifOpen`.
- **Template Method (masonry)**: `masonry-layout 4.2.2` packs the timeline 1→2→3 columns (`TimelineWaterfall.svelte`) with an explicit `columnWidth`; wide tiles use `span-2/3`.
- **Command**: `Popover` open/close via `bind:open` + `use:clickOutside`.

### Repo-specific / emergent patterns
- **Topbar vs Menubar split**: `Topbar 64px #fbf9f9` (global nav: Home/Profile/Explore/Events/Grou ps) vs `Menubar 48px #f5f3f3` (filters: Following/Local/Public/<lists>/More vs Discover/Hot/Tags/People/Links vs subscribed Groups/More, and on a profile the profile's own tabs About/Posts/Photos/Videos: sub-routes of `/accounts/[acct]`, where the base path itself is the About tab and `/about` is its alias). Tabs take an optional `icon` (Material Symbols) and `/settings` renders a single non-filter `⚙ Settings` tab (docs/research/reference-2013-2013-settings.md §1). Explore grey rules come from `discoveryTabSupport()` in `src/lib/api/discovery.ts`. Structure: `src/lib/components/Topbar.svelte` + `Menubar.svelte` with `active` prop, swappable per route. Why: the 2013 reference had a single bar; the Fediverse needs where-am-I vs what-slice.
- **Sensitive names in mocks**: HTML uses `href="#"` with `title="maps to mastodon.social/..."`, real URLs only in `README.md` sidecar. Why: mocks stay server-agnostic, docs are source of truth, avoids hardcoding `https://mastodon.social`.
- **Icons only when active**: `Home` shows the `home` icon only on `/`, `Explore` only on `/explore`, `Groups` only on `/groups`. Why: mimics the reference's tab underline + avoids icon clutter.
- **Grey not hide**: unsupported on Pixelfed/GTS/Mobilizon is `opacity-40 pointer-events-none` + tooltip, not `display:none`. Why: uniform UX, visible but disabled (seen with Events).
- **Grey needs a visible reason**: a greyed control always states why it is unavailable as text in its own row (linked to the control by `aria-describedby`), not only in a `title` tooltip, and a control that can never become available is cut rather than greyed. Greying is for a setting the user can unlock on the same screen (the column count under single-column layout, a per-type alert under the desktop master switch) or for a server feature they should learn is unsupported; a placeholder with no path to an enabled state ("Auto backup") is removed. Why: a disabled control whose cause is invisible reads as broken, and tooltips reach neither touch nor screen readers.
- **One button box, two fills**: action buttons take `.primary-action` (borderless, `radius 4px`, `padding 8px 20px`, `14px/600`, `hover opacity .92`, `disabled opacity .6`) or `.secondary-action` (same box, `1px var(--border-color)` outline on `var(--dialog-bg)`); the fill is a separate utility: `.primary-theme-bg-color` for the primary, nothing for the outline. Both live in `src/lib/styles/theme.css` beside `.circle-btn`, so peer actions (Group `Join` + composer `POST`) render identically instead of drifting. Don't hardcode a hex fill here (`--success` is a state colour, not a button colour). Why: the button box had been copy-pasted seven times with drifting padding/font/radius.
- **Card tokens**: cards are `1px solid var(--border-color)` + `radius 2px` (the 2013 flat rect) + `0 1px 4px rgba(0,0,0,.14)`; stack them with a `gap`, never per-child `margin-bottom`, and let the stack fill its column: a one-off `max-width` on the tile wrapper is what desynchronises a card stack's left/right edges (see the group view's composer/join/tile column). Tile gutter is `24px` = `TIMELINE_WATER_FALL_GUTTER` (`src/lib/constants.ts`), the same value `MasonryGrid` and `TimelineWaterfall` use. Why: one number owns the rhythm, and every card in a column reads as one aligned stack.
- **Base rect popovers**: waffle `320px` and notifications `320px` share `bg #fff 1px #c2c6d5 2px 0 8px 24px` + `absolute right-0 top-10` + `hover:bg-surface-container-low`. Why: the reference's waffle used the same rect as notifications.
- **Lists: never the word "circles"**: the word is *list* everywhere (route `/lists`, `ListEditor`, `ListPicker`, i18n `lists_*`); the round coloured disc *motif* stays. "Circle" is retired as a word: use *list*, *followers*, *following* or *mutuals* depending on context. Mastodon lists only hold accounts you follow, so the editor shows "People you follow" and the picker follows first. Why: honest ActivityPub semantics, familiar feel.
- **Groups**: generic `type Group` actors resolved via the home server (`searchAccount`, `account.group` as a hint) with a WebFinger fallback that tries the home server then the **target domain itself** and must end at a `Group` actor; join = `follow`. Cover images fall back to a deterministic oklch gradient derived from the group name (`src/lib/colors.ts`). Suggestions come only from the user's **group providers** (Settings: domains or handles), never hardcoded. Why: works on any server, no dependency on one group service.
- **Newspaper packer required**: CSS `column-count` cannot pack `span-2/3` (Festival Panorama clipped). The app uses `masonry-layout 4.2.2`. Why: the reference masonry had 2-/3-col featured tiles.
- **Hashtag bandage flip**: `#tag` top-right `absolute` flips card `perspective 1200px` `rotateY 180` to hashtag carousel (thread). Why: reference frame 01257 hover → 01258 turn.
- **Post anatomy**: header (avatar/name/visibility/time/menu/bandage) → content inline #tag → media alt flip → hashtags row below image → action bar `+1 | repost | Add comment inline | bookmark` → comments facepile 5. Why: the reference tile + Mastodon semantics (favourite owns red/white, bookmark far right).
- **Motion tokens + the real element flies**: every duration/curve lives in `src/lib/motion.ts` (measured from the reference videos, see `docs/Animations.md`). Morphs move the *real* element (the sharebox is the collapsed card, grown); copies are used only where the reference shows the original staying behind (dragging people). Why: a flown clone carries the old content and reads as a swap.
- **Themes via tokens**: presets in `src/lib/themes/presets.ts` resolve to CSS custom properties; Light (default) + Dark. Blue `--primary` is the active/link colour; red `--brand-mark` is only the logo's "+". The picker is hidden until Dark covers the components that still hardcode hex values. Why: one source of truth, future themes without rewrites. The semantic layer on top of these tokens (button roles, shape/motion rules, Button/Notice/Card recipes) lives in the wiki's [Design-System.md](docs/Design-System.md), mirrored from a live interactive reference ("Activity+ Design System", linked at the top of that page); check it before styling a new button or notice variant.
- **Wire-format seam**: `Scripts/frames.json` is per-frame `path → app-path` + `strategy full/zoom/unverifiable` + 250-token note, consumed by `score_parity.py` (Playwright snapshot + SSIM + VLM). Why: gives AI vision without running app.
- **Request budget**: requests are a 300-per-5-min budget (GTS per IP, Mastodon per token). All raw `fetch` goes through the single gate in `src/lib/api/http.ts` (`gateFetch`: breaker + `X-RateLimit-*` tracking + priority + 4-in-flight queue + GET dedupe); megalodon callers guard with `guardAppCall` / `noteAppError`. Priorities: `user` (clicks/posts) > `view` (visible page) > `background` (previews/insights/probes, shed below reserve). Fetch policy: nothing per card on mount (near-viewport + `replies_count > 0` only), batch per-item lookups (`getRelationships(ids)`), stream first / poll second (poll pauses when hidden), at most 2 auto pages without a real scroll, capability before probe, stale-while-revalidate boot data (lists/groups/trending/admin flag persisted). Why: one home load used to cost 50-150+ requests; target is ≤15 cold, ≤5 warm.

## Anti-patterns / things to avoid here
- Don't add `Vue`/`webpack` deps (the Vue source is gone; history only).
- Don't use trademarked product names (the old network, the old network, reference-2013) or the old Cuckoo names in anything user-facing; the product is **Activity+**. Reference paths/timestamps in dev notes are fine.
- Don't fly a clone for a morph: animate the real element (see Motion tokens above).
- Don't hardcode group or list suggestions (use the providers setting).
- Don't hardcode `https://mastodon.social` in HTML (use sidecar titles).
- Don't use `display:none` for unsupported features (use grey); don't grey a control that can never be enabled (cut it) or leave a greyed control without its reason in visible text.
- Don't hand-roll a button's box (border/radius/padding/font/disabled): take `.primary-action`/`.secondary-action` and pick the fill.
- Don't cap one card in a column with a one-off `max-width` (it breaks the shared edges) or space a card stack with per-child margins (use the gutter).
- Don't invent patterns not in code (e.g. no Repository layer: it's direct `megalodon` + `fetch`).
- Don't reformat mocks to PostCSS (keep CDN for throwaway parity).

## Enforcement & evolution
- `bun run check` must stay green (`svelte-check` strict). Run `bun run build` before commit.
- Update this doc when `Topbar/Menubar` or `frames.json` or `masonry` patterns change (PR review).
- `AGENTS.md` references this guide and the other root artifacts.
