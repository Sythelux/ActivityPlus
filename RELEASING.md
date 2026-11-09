# Releasing Activity+

This is the authoritative branching, pull-request and versioning policy for
Activity+. It exists so the git tag, the `package.json` version and the container
image tag cannot drift apart again.

- **SemVer** for the product version (`MAJOR.MINOR.PATCH[-prerelease]`).
- **Git-flow branches** with `main` as the released line and `develop` as integration.
- **The version bump belongs to the release PR**, never to a feature PR.
- **Image tags are derived from `package.json`**, never typed by hand.
- **Release and `sha-` tags are immutable.** `latest` and `develop` are the only
  moving tags, and `latest` never points at a pre-release.

The image is built and pushed by `Scripts/publish-image.sh`; the Woodpecker
pipelines live in [`.woodpecker/`](.woodpecker/README.md).

---

## 1. Versioning (SemVer 2.0.0)

The single source of truth is `package.json` → `version`. The image tag is
`v` + that value, so `0.9.1` becomes `v0.9.1`.

| Change | Pre-1.0 (`0.y.z`) | 1.0 and later |
|---|---|---|
| Breaking change | bump `MINOR` and call it out in the release notes | bump `MAJOR` |
| New feature, backward compatible | bump `MINOR` (`0.9.0` → `0.10.0`) | bump `MINOR` |
| Fix only, backward compatible | bump `PATCH` (`0.9.0` → `0.9.1`) | bump `PATCH` |

Pre-1.0 is deliberately permissive: anything may change, but a milestone still
gets a `MINOR` bump so the roadmap stays readable. `1.0.0` is the 2013 release
milestone; after that the normal SemVer rules apply.

### Pre-releases

Use the standard ladder, and only on a `release/*` branch:

```
v0.9.1-rc.1  <  v0.9.1-rc.2  <  v0.9.1
```

`alpha` and `beta` are for public previews; `rc` is the release candidate that
gets deployed and tested. Each pre-release is its own immutable git tag and
image tag. **`latest` is never moved to a pre-release.**

### What is not allowed

- No semver build metadata in image tags: OCI tags allow `[A-Za-z0-9_.-]`, so
  `v0.9.1+build.7` is invalid. Use `v0.9.1-rc.1` or `sha-4f82553`.
- No moving a published git tag. If a release is wrong, cut the next `PATCH`;
  do not `--force` a tag that someone may have fetched.
- No version bump inside a feature or fix PR. It causes merge conflicts and makes
  the tagged commit disagree with the image, which is exactly how `v0.9.0`
  (tagged at `f2f731a`) and the first `v0.9.1` image (built from `HEAD`) drifted.

---

## 2. Branches

| Branch | Purpose | Cut from | Merges into | Image tag |
|---|---|---|---|---|
| `main` | Released line. Every commit is a release. | - | - | `vX.Y.Z` at the tag |
| `develop` | Integration trunk. All feature/fix PRs land here. | `main` | - | `develop` |
| `feature/<issue>-<slug>` | One story or task. | `develop` | `develop` | none (PR build only) |
| `fix/<issue>-<slug>` | A bug fix that is not urgent enough for a hotfix. | `develop` | `develop` | none (PR build only) |
| `release/<X.Y.Z>` | Stabilisation: version bump, release notes, release-blocking fixes only. | `develop` | `main` | `vX.Y.Z-rc.N` |
| `hotfix/<issue>-<slug>` | Production fix. | `main` | `main` | `vX.Y.(Z+1)` at the tag |

Rules:

- `main` and `develop` are **protected** in Forgejo: no direct pushes, PRs only,
  required checks must pass.
- A feature branch is rebased on its target before merge; do not merge `develop`
  into a feature branch just to catch up.
- Delete the branch after merge.
- Forgejo's default branch stays `develop`; PRs target it unless they are a
  release or hotfix.

---

## 3. Pull requests

- **One issue per PR.** The PR body links the issue; commits carry `ref: #N`.
- **Target `develop`** for `feature/*` and `fix/*`. Target `main` only for
  `release/*` and `hotfix/*`.
- **Merge commit, not squash.** The scoped commits and their `ref:` trailers are
  the history we want; squashing collapses them into one opaque commit. The merge
  commit title follows the scoped form:
  `scope: Summary (#<pr>)`.
- **Required checks:** `bun run test`, `bun run check`, `bun run build`, and a
  container build. The image is not pushed from a PR.
- **One human approval.** A release PR additionally needs the milestone's
  acceptance criteria met (the release gate).
- **Commits** use the scoped form and the co-author trailer required by
  [AGENTS.md](AGENTS.md). Agents stage; a human commits and merges.

---

## 4. Release flow

1. **Feature freeze.** When the milestone's tickets are done, cut the release
   branch from `develop`:
   ```sh
   git switch develop && git pull --ff-only
   git switch -c release/0.9.1
   ```
2. **Bump to the first release candidate** on the release branch:
   ```json
   "version": "0.9.1-rc.1"
   ```
   Update the release notes. Commit:
   `git commit -m "release: Set version 0.9.1-rc.1"`.
3. **Open the release PR `release/0.9.1` → `main`** and keep it open until the
   final. Pushing the release branch publishes `v0.9.1-rc.N` and `sha-<short>`;
   it does **not** move `latest`.
4. **Deploy and test the rc.** Fixes go onto the release branch, each with an
   `-rc.N` bump and tag. No new features.
5. **Final release.** Set `package.json` to `0.9.1`, commit
   `release: Set version 0.9.1`, merge the release PR to `main`.
6. **Tag the merge commit on `main`:**
   ```sh
   git switch main && git pull --ff-only
   git tag -a v0.9.1 -m "v0.9.1"
   git push origin v0.9.1
   ```
   CI publishes `v0.9.1`, `latest` and `sha-<short>`.
7. **Back-merge `main` → `develop`** so the version bump is not lost:
   ```sh
   git switch develop
   git merge --no-ff main -m "chore: Back-merge v0.9.1"
   git push origin develop
   ```
8. Delete `release/0.9.1`, close the milestone, and record the image digest in
   the release notes.

The invariant: **the tagged commit contains the version in `package.json`, and
the image tag is `v` + that version.** A tag that does not satisfy both is a bug.

---

## 5. Hotfix flow

A production fix that cannot wait for the next milestone:

1. `git switch main && git pull --ff-only`
2. `git switch -c hotfix/123-fix-login`
3. Bump `PATCH` in `package.json`, add the fix, commit scoped.
4. PR `hotfix/123-fix-login` → `main`; required checks plus one approval.
5. Merge, then tag the merge commit on `main`:
   `git tag -a v0.9.2 -m "v0.9.2"` and push the tag.
6. Back-merge `main` → `develop`.
7. Delete the hotfix branch.

Hotfixes never go through `release/*`; the patch version is the release.

---

## 6. Image tags and CI triggers

`Scripts/publish-image.sh` derives every tag from the event and `package.json`.
The Woodpecker pipelines in [`.woodpecker/`](.woodpecker/README.md) call it.

| CI event | Ref | Tags pushed |
|---|---|---|
| `pull_request` | any | none, build and test only |
| `push` | `develop` | `develop`, `sha-<short>` |
| `push` | `release/*` | `v<version>` (the `-rc.N` from `package.json`), `sha-<short>` |
| `tag` | `vX.Y.Z` (stable) | `vX.Y.Z`, `latest`, `sha-<short>` |
| `tag` | `vX.Y.Z-rc.N` | `vX.Y.Z-rc.N`, `sha-<short>`, no `latest` |
| `manual` | any | derived from the branch and version |

Tag meanings:

- **`vX.Y.Z`**, immutable release. What a deployment should pin.
- **`sha-<short>`**, immutable traceability tag for every published build.
- **`develop`**, moving integration build; never use it in production.
- **`latest`**, moving pointer to the newest **stable** release. It skips
  pre-releases, so `latest` is never an rc.

---

## 7. Registry (Zot)

The image lives at `registry.example.com/activityplus`.

- **Auth:** Zot with an htpasswd Basic realm. The publisher needs `read`,
  `create` and `update` on `activityplus/activityplus` (or `syd/**`, or `adminPolicy`).
- **CI secrets:** `CONTAINER_REGISTRY_USER` and `CONTAINER_REGISTRY_TOKEN` (fed through
  `--password-stdin`). A local publisher can run
  `podman login registry.example.com` instead.
- **Media type:** the build uses `--format docker`, which keeps the
  `HEALTHCHECK`; Zot accepts Docker schema 2 as well as OCI manifests.
- **Moving tags:** if Zot's `detectManifestCollision` policy is enabled for the
  publisher, re-pushing `latest` or `develop` returns `409`. Either disable that
  action for the CI user or publish immutable tags only.
- **Retention/GC:** keep tagged manifests. All release and `sha-` tags are
  tagged, so they survive retention.
- **Multi-arch:** amd64 today. If arm64 is added later, publish a manifest list
  (`podman manifest create` / `buildah manifest`) under the same version tag.

---

## 8. Bootstrapping (one-time)

`main` is still at the 2018 initial commit; it has never carried a release.
It is an ancestor of `develop`, so it can be fast-forwarded without rewriting
history.

```sh
# 1. main catches up to the last real release commit (v0.9.0 = f2f731a).
git switch main
git merge --ff-only v0.9.0
git push origin main

# 2. Align the already-published v0.9.1 image with a git tag.
git switch develop
git switch -c release/0.9.1
# package.json is already 0.9.1; commit only the release files (leave any
# unrelated staged work alone).
git commit -m "release: Set version 0.9.1" -- \
  package.json README.md Scripts/publish-image.sh RELEASING.md .woodpecker
git switch main
git merge --no-ff release/0.9.1 -m "release: v0.9.1"
git tag -a v0.9.1 -m "v0.9.1"
git push origin main v0.9.1

# 3. Back-merge and clean up.
git switch develop
git merge --no-ff main -m "chore: Back-merge v0.9.1"
git push origin develop
git branch -d release/0.9.1
```

Then protect `main` and `develop` in Forgejo (Settings → Branches): no direct
pushes, require a PR and the CI checks.

---

## 9. Decision log

- **Merge commits over squash.** Scoped commits plus `ref: #N` are the project's
  history; squashing loses both. The PR title is still a single scoped summary.
- **Version bump only in the release PR.** Feature PRs never touch
  `package.json`, so they cannot conflict on the version and the release commit
  is the one place the version changes.
- **`latest` is stable-only.** A user or deployment pinning `latest` must not
  receive an rc. `develop` is the moving integration tag.
- **Immutable tags.** Rebuilding a released version must be reproducible; moving
  a tag breaks that. The `v0.9.0` tag at `f2f731a` and the `v0.9.1` image built
  from `HEAD` are the cautionary tale this policy exists to prevent.
- **`sha-<short>` on every published build.** It identifies the exact commit even
  when the version tag is moving or a release is rebuilt.
