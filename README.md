<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/banner-dark.png">
  <img alt="Activity+: the social network+ you knew in 2013, now on the Fediverse" src=".github/banner.png">
</picture>

# Activity+ (ActivityPlus)

A client for Mastodon and other Fediverse platforms (Pleroma, Akkoma, GoToSocial, …)
with the calm, card-based look of 2013 social networking: a masonry stream, lists you
drag people into, groups, and a sharebox that unfolds from the stream.
SvelteKit 2 + Svelte 5 + Vite 8 + TypeScript (strict), PWA.

It talks to your server through [megalodon](https://github.com/h3poteto/megalodon), so it
runs against any Mastodon-compatible instance. Server differences are handled in one
place (`src/lib/api/`); features a server can't do are shown greyed out, not hidden.

## Status

Pre-alpha. Timelines, profiles, notifications, compose, lists, settings and the admin
pages work against a real server. Events, Groups, Gatherings and Places are built but
greyed out as coming soon. Events, Gatherings and Places need a second service set up in
Settings, Groups needs one only for posting, and all four need more testing first. The list
lives in `COMING_SOON_PATHS` in `src/lib/constants.ts`.

## How it works

![A subway map: your server is the city, Activity+ the main station every feature line runs through, and the optional services are stations outside the city](.github/how-it-works.png)

| Where | Feature | Status | Built on | What Activity+ adds | You set up |
|---|---|---|---|---|---|
| Topbar | Home: Following, Local, Public, a tab per list | available | Your server's timelines, kept live over its streaming API | Masonry layout, a "new posts" notice, each boosted post shown once | Nothing |
| Home | Catch up | available | The same timelines, paged back up to 12 hours | Filters, sorting by activity, posts grouped by person | The middle step (default 6 hours) |
| Topbar | Profile | available | Account fields, featured tags, endorsements, followers and following | Verified identities on the profile | A Keyoxide server (optional) |
| Topbar | Search | available | Your server's search | Search operators and kind filters | Nothing |
| Topbar | Explore: Discover, Tags, Links | available, greyed where a server has no data | Your server's trending tags and links, or counts from recent posts | Related tags, one page for a tag | Nothing |
| Explore, Waffle | What's Hot | available | Your server's trending posts, or recent local and public posts | Its own ranking and mixing | Nothing |
| Explore, Waffle | People | available | Your server's suggestions or directory, your follows and followers | Friends of friends, ranked by your past interactions | Nothing |
| Waffle | Lists | available | Your server's native lists | Lists as stream tabs, drag people in, one colour per list | Nothing |
| Waffle | Notifications | available | Your server's notifications and read markers | Filters, an unread badge, optional browser notifications | Browser permission |
| Waffle | Settings | available | Your browser; some account settings on your server | One search across all settings, deployment presets | Nothing |
| Waffle | Admin | server admins only | Your server's admin API | One panel for Mastodon, GoToSocial and Pleroma/Akkoma | An admin account |
| Topbar | Groups | coming soon | ActivityPub group accounts, group servers, PeerTube | Joining is following, posting is mentioning the group | Nothing to read; a group provider to post |
| Topbar | Events | coming soon | Event posts from Mobilizon and Gancio, Mobilizon search | Event cards, saving events, calendar files | Mobilizon servers |
| Waffle | Gatherings | coming soon | Jitsi rooms and your direct messages | Invite posts and grouped chats | A Jitsi server |
| Waffle | Places | coming soon | Map links in posts, OpenStreetMap via Nominatim, Wikimedia Commons | Place pages and reviews as ordinary posts | A Nominatim server |
| Waffle | Photos, Pages | not built yet | | | |

The wiki explains [each screen](https://github.com/Sythelux/ActivityPlus/wiki#feature-tour) and
[how each feature is built](https://github.com/Sythelux/ActivityPlus/wiki/How-It-Works).

## Parts

| Path | What it is |
|------|------------|
| `src/lib/` | Shared code (`$lib` alias): API facade over `megalodon` (`api/`), stores, i18n, themes, motion tokens, components |
| `src/routes/` | File-based pages, timelines, profile, notifications, settings, lists, groups, admin, login |
| `static/` | Fonts, app icons (placeholder mark), PWA manifest, robots |
| `Scripts/` | `publish-image.sh` (container build and publish) and `type-pass/` (the typography checker behind `bun run check`) |
| `tests/server/` | Server-response specs that boot the built server |
| `.woodpecker/` | CI pipelines |
| `.github/` | README banner, social preview, feature tour and how-it-works map (sources in `art/`, re-render with `art/render.sh`); wiki screenshots in `screenshots/`, taken by `art/screenshots/shoot.mjs` against an invented server |

## Quick start

Requires **bun** 1.3+ and Node 24+ (Vite runs on Node). Use `bun run <script>`, plain
`bun build` is bun's bundler, not this project's build.

```sh
bun install
bun run dev       # Vite dev server (opens a browser)
bun run check     # svelte-kit sync + svelte-check (types + templates)
bun run build     # production build
bun run preview   # preview the production build
bun run test      # Vitest suite
bun run lint:dashes  # check tracked text files for em and en dashes
```

`bun install` also runs `git config core.hooksPath .githooks`, which enables a
pre-commit hook that runs the dash check.

Copy `.env.example` to `.env.local` for local overrides (`.env`/`.env.local` are
gitignored).

## Deployment (container)

Build and run with Docker or Podman (the same `Containerfile` works for both):

```sh
podman build -f Containerfile -t activityplus .
podman run --rm -p 3000:3000 \
  -e PUBLIC_ORIGIN=https://plus.example.org \
  -e PUBLIC_ACTIVITYPLUS_GROUP_PROVIDERS=groups.example.org,@art@gallery.example \
  -e PUBLIC_ACTIVITYPLUS_VIDEO_PROVIDERS=meet.example.org \
  -e PUBLIC_ACTIVITYPLUS_IDENTITY_PROVIDERS=keyoxide.example.org \
  activityplus
```

The image runs a **stateless** Node server: it serves the client app and a
`/config.json` endpoint that exposes the admin-set values above. All user data
lives in the browser's `localStorage`; the server stores nothing and sets no
cookies, so no consent banner is needed.

**Link previews.** Every Activity+ URL unfurls as one app card (title, a line of
description, `static/og-image.png`); no page previews its own content. Set
`PUBLIC_ORIGIN` to the deployment's public address so the card's image URL is
absolute, which Signal on Android and WhatsApp require; it is read at runtime, so a
restart applies it. To check a deployment, `curl -s https://your.host/ | grep og:`
and paste a link with a fresh query (`?v=2`) into Telegram or Signal; Mastodon caches
cards for about two weeks.

(Build the image with `--format docker` so the `HEALTHCHECK` is kept. Podman
adds it only for the docker image format; plain `podman build` and `docker build`
work either way.)

The env vars are comma-separated and read at container start, change them and
restart, no rebuild required. In Settings they show up read-only under
"Set by your server admin", and users can still add their own entries on top:

For group providers, admin entries come first and are locked, and user additions
follow. For video (Jitsi) and identity (Keyoxide) providers, the user's own pick
wins and the admin's is the fallback when the user set nothing.

### Publishing the image

`Scripts/publish-image.sh` builds and, with `--push`, publishes the image to the
configured registry. The default is the example Zot registry
(`registry.example.com/activityplus`); override `REGISTRY`/`REPOSITORY` to
publish elsewhere (Docker Hub, GHCR, a Forgejo package registry):

```sh
# Local: explicit tags
Scripts/publish-image.sh --push --tags "v0.9.1 sha-4f82553 latest develop"

# Another registry
REGISTRY=docker.io REPOSITORY=<user>/activityplus \
  Scripts/publish-image.sh --push --tags "v0.9.1 latest"

# CI: credentials via env, tags derived from the event
CONTAINER_REGISTRY_USER=... CONTAINER_REGISTRY_TOKEN=... Scripts/publish-image.sh --push
```

The version comes from `package.json`. Without `--tags` the script always
publishes an immutable `sha-<short>`, adds `v<version>` + `latest` on a tag push,
and `develop` on a push to `develop`. A Zot registry uses Basic auth, so the
runner needs `CONTAINER_REGISTRY_USER`/`CONTAINER_REGISTRY_TOKEN` (fed through
stdin) or a prior `podman login "$REGISTRY"`.

## Documentation

- [Wiki](https://github.com/Sythelux/ActivityPlus/wiki): install, configuration, the feature tour, server support, contributing
- [`STYLE_GUIDE.md`](./STYLE_GUIDE.md): code and design conventions
- [`RELEASING.md`](./RELEASING.md): branch, PR, SemVer and image-tag policy
- [`NOTICE.md`](./NOTICE.md): upstream credit and bundled font licences

## License

MIT. Activity+ was originally based on Cuckoo.Plus by Morse_Guo (MIT, © 2018); see
[NOTICE.md](./NOTICE.md).
