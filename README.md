# Activity+ (ActivityPlus)

*The social network+ you knew in 2013, on the Fediverse.*

A client for Mastodon and other Fediverse platforms (Pleroma, Akkoma, GoToSocial, …)
with the calm, card-based look of 2013 social networking: a masonry stream, lists you
drag people into, groups, and a sharebox that unfolds from the stream.
SvelteKit 2 + Svelte 5 + Vite 8 + TypeScript (strict), PWA.

It talks to your server through [megalodon](https://github.com/h3poteto/megalodon), so it
runs against any Mastodon-compatible instance. Server differences are handled in one
place (`src/lib/api/`); features a server can't do are shown greyed out, not hidden.

## Status

Pre-alpha. Timelines, profiles, notifications, compose, lists, groups, settings and the
admin pages work against a real server; details per feature live in the docs.

## Parts

| Path | What it is |
|------|------------|
| `src/lib/` | Shared code (`$lib` alias): API facade over `megalodon` (`api/`), stores, i18n, themes, motion tokens, components |
| `src/routes/` | File-based pages, timelines, profile, notifications, settings, lists, groups, admin, login |
| `static/` | Fonts, app icons (placeholder mark), PWA manifest, robots |
| `Scripts/` | Python harness: reference videos → frames → spec packs → parity scoring, plus a mocked-API recorder (not shipped) |
| `docs/` | Product/feature docs, a clone of the Forgejo wiki (separate git repo, gitignored here) |
| `Ref/` | Gitignored reference material, 2013 how-to videos, mocks, upstream source (read-only) |
| `.tmp/` | Gitignored scratch space; safe to delete |

## Quick start

Requires **bun** 1.3+ and Node 24+ (Vite runs on Node). Use `bun run <script>`, plain
`bun build` is bun's bundler, not this project's build.

```sh
bun install
bun run dev       # Vite dev server (opens a browser)
bun run check     # svelte-kit sync + svelte-check (types + templates)
bun run build     # production build
bun run preview   # preview the production build
```

Copy `.env.example` to `.env.local` for local overrides (`.env`/`.env.local` are
gitignored). There is no test runner wired up yet. To click through the app without a
server, run the mocked-API recorder: `Scripts/.venv/bin/python Scripts/mock_record.py --headed`
(with `bun run dev --port 5199` running).

## Documentation

- [`docs/`](./docs/): feature docs and reference pages (Forgejo wiki clone)
- [`Scripts/README.md`](./Scripts/README.md): the video → spec → parity harness
- [`STYLE_GUIDE.md`](./STYLE_GUIDE.md): authoritative code and design conventions
- [`LEARNINGS.md`](./LEARNINGS.md): hard-won, non-obvious gotchas
- [`AGENTS.md`](./AGENTS.md): agent entrypoint / repo map

## License

MIT. Activity+ was originally based on Cuckoo.Plus by Morse_Guo (MIT, © 2018); see
[NOTICE.md](./NOTICE.md).
