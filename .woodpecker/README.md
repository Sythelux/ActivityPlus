# Woodpecker CI

Pipelines for a self-hosted Woodpecker instance. They target **Woodpecker >= 3.0** (`steps:` map,
secrets through `environment: { VAR: { from_secret: NAME } }`).

The release rules these pipelines implement live in
[`RELEASING.md`](../RELEASING.md). This file only covers the CI wiring.

| Pipeline | File | Trigger | What it does |
|---|---|---|---|
| `build` | `build.yml` | push, PR, tag, manual | `bun run test`, `check`, `build` |
| `publish` | `publish.yml` | push to `develop` / `release/**`, tag, manual | builds and pushes the image via `Scripts/publish-image.sh` |

`publish` declares `depends_on: [build]`, so a failing test, check or build
stops the push before anything reaches the registry.

## Image tags

Every published build gets an immutable `sha-<short>` tag. The rest depends on
the event:

| Ref | Tags |
|---|---|
| PR | none (build/test only) |
| `develop` push | `develop`, `sha-<short>` |
| `release/X.Y.Z` push | `v<version>` (`X.Y.Z-rc.N` from `package.json`), `sha-<short>` |
| `vX.Y.Z` tag | `vX.Y.Z`, `latest`, `sha-<short>` |
| `vX.Y.Z-rc.N` tag | `vX.Y.Z-rc.N`, `sha-<short>` (no `latest`) |
| manual | derived from the checked-out branch and `package.json` |

`latest` is stable-only. A pre-release never moves it.

Images that get the `develop` tag are built with `--build-arg BUILD_COMMIT=<short>`, so
Settings > About reads `Activity+ 0.9.1 (0bf431b)`. Release and release-candidate
images leave it empty and show the version alone.

## Secrets (repo level)

| Secret | Used by | Value |
|---|---|---|
| `CONTAINER_REGISTRY_USER` | `publish` | Registry user with `read` + `create` + `update` on the repository |
| `CONTAINER_REGISTRY_TOKEN` | `publish` | That user's password/token |

The registry defaults to `registry.example.com/activityplus` in the script.
To move it (Docker Hub, GHCR, a Forgejo package registry), create
`CONTAINER_REGISTRY` and `CONTAINER_REPOSITORY` secrets and uncomment the two
mappings in `publish.yml`, or change the two defaults in
`Scripts/publish-image.sh`. Nothing else in the release flow changes.

## Runner

`publish` declares `labels: type: image`, matching the dedicated image agent
on the Woodpecker instance. It uses **rootless buildah** inside
the step:

- `alpine:3.23` with `buildah`, `netavark`, `aardvark-dns`, `bash`, `git`,
  `nodejs`;
- `buildah --storage-driver=vfs --isolation=chroot`, no privileged container,
  no `/var/run/docker.sock`, no trusted repo;
- the script runs `buildah login` with `--password-stdin`, so the password never
  appears in the command line.

If the pipeline is never picked up, check that an agent advertises
`labels.type=image`; unlabelled agents will not run it.

## Local equivalent

The same script is the local path:

```sh
# Explicit tags
Scripts/publish-image.sh --push --tags "v0.9.1 sha-4f82553 latest develop"

# Or let it derive the tags from the current branch / CI env
Scripts/publish-image.sh --push
```

For a local rootless-buildah run (the CI path):

```sh
ENGINE=buildah Scripts/publish-image.sh --push
```

## Gotchas

- **Tag grammar.** OCI tags allow `[A-Za-z0-9_.-]`; semver build metadata (`+`)
  is invalid. Use `vX.Y.Z-rc.N` or `sha-<short>`.
- **Buildah tagging.** `buildah tag` uses the default overlay store and fails
  over overlayfs (`'overlay' is not supported over overlayfs`). The script
  therefore passes every `-t` to the single build, so all tags land in the same
  `vfs` store the push reads. Do not reintroduce a separate `buildah tag` step.
- **Moving tags.** If Zot's `detectManifestCollision` is enabled for the
  publisher, re-pushing `latest` or `develop` returns `409`. Disable that action
  for the CI user, or publish immutable tags only.
- **Retention/GC.** Keep tagged manifests; every published tag above is tagged,
  so Zot's retention will not collect it.
- **`latest` on a pre-release.** The script refuses to add `latest` for a
  version containing `-`, even on a tag push. If you pass `--tags` explicitly,
  that protection is bypassed.
- **Woodpecker `when` branches.** `release/*` is a glob, not a regex; keep the
  quotes in YAML.
