#!/usr/bin/env bash
# Build and publish the Activity+ container image to the example Zot registry.
#
# Local, explicit tags (the usual first publish):
#   Scripts/publish-image.sh --push --tags "v0.9.1 latest develop"
#
# CI, tag push (git tag v0.9.1):
#   CONTAINER_REGISTRY_USER=... CONTAINER_REGISTRY_TOKEN=... Scripts/publish-image.sh --push
#   -> v<package.json version>, latest (stable only), sha-<short>
#
# CI, merge/push to develop:
#   CONTAINER_REGISTRY_USER=... CONTAINER_REGISTRY_TOKEN=... Scripts/publish-image.sh --push
#   -> develop, sha-<short>
#
# CI, release branch (package.json says X.Y.Z-rc.N):
#   CONTAINER_REGISTRY_USER=... CONTAINER_REGISTRY_TOKEN=... Scripts/publish-image.sh --push
#   -> vX.Y.Z-rc.N, sha-<short> (never latest)
#
# CI, pull request (no publish):
#   Scripts/publish-image.sh
#   -> builds and tags locally only
#
# Registry: the defaults target the example Zot registry
# (registry.example.com/activityplus). That is a default, not a rule:
# override REGISTRY and REPOSITORY for Docker Hub, GHCR, Forgejo Packages or
# any other OCI registry:
#   REGISTRY=docker.io REPOSITORY=<user>/activityplus Scripts/publish-image.sh --push
#
# Auth: either run `podman login "$REGISTRY"` first, or export
# CONTAINER_REGISTRY_USER + CONTAINER_REGISTRY_TOKEN. The token is always fed
# through stdin, never as an argv value.
#
# Engines: podman (default), docker, buildah. `buildah` is the rootless CI
# path (vfs storage + chroot isolation, no privileged container, no socket).
#
# Zot specifics baked in:
#   - Docker image format keeps the Containerfile HEALTHCHECK; Zot accepts
#     Docker schema 2 as well as OCI manifests.
#   - Pushing an existing tag moves it. The immutable sha-<short> tag is
#     therefore always published.
#   - latest is only published for a stable version (no `-rc` suffix).
#   - If the registry has detectManifestCollision enabled for this user,
#     re-pushing latest/develop fails with 409. Drop those tags in that case.
#
# Policy: see RELEASING.md. Version source: package.json.

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# --- configuration (override with env vars) ---------------------------------
# Defaults for this deployment; override both to move the image to another
# registry (docker.io, ghcr.io, a Forgejo package registry, ...).
REGISTRY="${REGISTRY:-registry.example.com}"
REPOSITORY="${REPOSITORY:-activityplus/activityplus}"
IMAGE="${REGISTRY}/${REPOSITORY}"
ENGINE="${ENGINE:-podman}"                 # podman | docker | buildah
CONTAINERFILE="${CONTAINERFILE:-Containerfile}"
PLATFORM="${PLATFORM:-}"                   # e.g. linux/amd64; empty = engine default
VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
DEV_BRANCHES="${DEV_BRANCHES:-develop bleeding}"
PUBLISH_DEV_TAG="${PUBLISH_DEV_TAG:-develop}"
RELEASE_BRANCH_GLOB="${RELEASE_BRANCH_GLOB:-release/*}"

# --- arguments --------------------------------------------------------------
PUSH=0
EXPLICIT_TAGS=""

usage() {
	cat <<'EOF'
Usage: Scripts/publish-image.sh [options]

  --push                Push the tagged image to the registry.
  --tags "TAG ..."      Explicit tags (space or comma separated); skips auto-tagging.
  --version VERSION     Override the version read from package.json.
  --engine ENGINE       podman (default), docker or buildah.
  --platform PLATFORM   Pass --platform to the build (e.g. linux/amd64).
  -h, --help            Show this help.

Without --tags the script derives tags from the CI context:
  tag push          -> v<version> + sha-<short> (+ latest when stable)
  release/* branch  -> v<version> + sha-<short>   (version is X.Y.Z-rc.N)
  develop branch    -> develop + sha-<short>
  anything else     -> sha-<short>
EOF
}

while [ $# -gt 0 ]; do
	case "$1" in
		--push) PUSH=1 ;;
		--tags)
			EXPLICIT_TAGS="${2:?--tags needs a value}"
			shift
			;;
		--version)
			VERSION="${2:?--version needs a value}"
			shift
			;;
		--engine)
			ENGINE="${2:?--engine needs a value}"
			shift
			;;
		--platform)
			PLATFORM="${2:?--platform needs a value}"
			shift
			;;
		-h|--help)
			usage
			exit 0
			;;
		*)
			echo "unknown option: $1" >&2
			usage >&2
			exit 2
			;;
	esac
	shift
done

if [ -z "$VERSION" ]; then
	echo "could not read version from package.json; pass --version" >&2
	exit 1
fi

TAG="v${VERSION#v}"
SHORT_SHA="$(git rev-parse --short HEAD)"

# --- derive the tag set -----------------------------------------------------
CI_EVENT="${CI_EVENT:-}"
CI_BRANCH="${CI_BRANCH:-${CI_COMMIT_BRANCH:-${GITHUB_REF_NAME:-}}}"

if [ -z "$CI_EVENT" ]; then
	if [ -n "${CI_COMMIT_TAG:-}" ] || [ "${GITHUB_REF_TYPE:-}" = "tag" ]; then
		CI_EVENT=tag
	elif [ -n "${CI_COMMIT_BRANCH:-}" ] || [ "${GITHUB_REF_TYPE:-}" = "branch" ]; then
		CI_EVENT=branch
	fi
fi

if [ -n "$EXPLICIT_TAGS" ]; then
	# shellcheck disable=SC2206
	TAGS=(${EXPLICIT_TAGS//,/ })
	# Keep an immutable trace tag even when the caller lists tags explicitly.
	TAGS+=("sha-${SHORT_SHA}")
else
	TAGS=("sha-${SHORT_SHA}")
	case "$CI_EVENT" in
		tag|release)
			TAGS+=("$TAG")
			case "$VERSION" in
				*-*) ;; # pre-release: latest stays on the last stable
				*) TAGS+=("latest") ;;
			esac
			;;
		branch|push|pr|pull_request)
			case "$CI_BRANCH" in
				$RELEASE_BRANCH_GLOB)
					# package.json already carries X.Y.Z-rc.N.
					TAGS+=("$TAG")
					;;
				*)
					for branch in $DEV_BRANCHES; do
						if [ "$CI_BRANCH" = "$branch" ]; then
							TAGS+=("$PUBLISH_DEV_TAG")
							break
						fi
					done
					;;
			esac
			;;
		"")
			# A local run follows the checked-out branch, but never guesses a
			# release tag: pass --tags for that.
			current="$(git branch --show-current || true)"
			case "$current" in
				$RELEASE_BRANCH_GLOB) TAGS+=("$TAG") ;;
				*)
					for branch in $DEV_BRANCHES; do
						if [ "$current" = "$branch" ]; then
							TAGS+=("$PUBLISH_DEV_TAG")
							break
						fi
					done
					;;
			esac
			;;
		*)
			;;
	esac
fi

# Deduplicate, drop blanks, keep first-seen order.
mapfile -t TAGS < <(printf '%s\n' "${TAGS[@]}" | awk 'NF && !seen[$0]++')
if [ "${#TAGS[@]}" -eq 0 ]; then
	echo "no tags to build" >&2
	exit 1
fi

case " ${TAGS[*]} " in
	*" latest "*)
		case "$VERSION" in
			*-*) echo "warning: latest would point at pre-release $VERSION" >&2 ;;
		esac
		;;
esac

# --- build ------------------------------------------------------------------
case "$ENGINE" in
	podman)
		# Docker format keeps the HEALTHCHECK; Zot accepts Docker schema 2.
		build_args=(build --format docker)
		;;
	docker)
		build_args=(build)
		;;
	buildah)
		# Rootless CI path: no privileged container, no docker socket.
		build_args=(--storage-driver=vfs --isolation=chroot build --format docker)
		;;
	*)
		echo "unsupported ENGINE: $ENGINE (podman|docker|buildah)" >&2
		exit 2
		;;
esac
if [ -n "$PLATFORM" ]; then
	build_args+=(--platform "$PLATFORM")
fi
build_args+=(-f "$CONTAINERFILE")
# Develop builds carry the commit so Settings > About can say which one it is.
# Releases and release candidates leave it empty and show the version alone.
case " ${TAGS[*]} " in
	*" ${PUBLISH_DEV_TAG} "*) build_args+=(--build-arg "BUILD_COMMIT=${SHORT_SHA}") ;;
esac
for tag in "${TAGS[@]}"; do
	build_args+=(-t "${IMAGE}:${tag}")
done
build_args+=(.)

echo "==> $ENGINE ${build_args[*]}"
"$ENGINE" "${build_args[@]}"

# --- push -------------------------------------------------------------------
push_image() {
	local tag="$1"
	echo "==> $ENGINE push ${IMAGE}:${tag}"
	case "$ENGINE" in
		buildah) "$ENGINE" --storage-driver=vfs push "${IMAGE}:${tag}" ;;
		*) "$ENGINE" push "${IMAGE}:${tag}" ;;
	esac
}

if [ "$PUSH" -eq 1 ]; then
	if [ -n "${CONTAINER_REGISTRY_USER:-}" ] || [ -n "${CONTAINER_REGISTRY_TOKEN:-}" ]; then
		if [ -z "${CONTAINER_REGISTRY_USER:-}" ] || [ -z "${CONTAINER_REGISTRY_TOKEN:-}" ]; then
			echo "set both CONTAINER_REGISTRY_USER and CONTAINER_REGISTRY_TOKEN, or neither" >&2
			exit 1
		fi
		printf '%s' "$CONTAINER_REGISTRY_TOKEN" |
			"$ENGINE" login "$REGISTRY" --username "$CONTAINER_REGISTRY_USER" --password-stdin
	fi

	# Immutable tags first, moving tags last: a 409 on latest/develop still
	# leaves the version and sha tags published.
	for tag in "${TAGS[@]}"; do
		case "$tag" in
			latest|"$PUBLISH_DEV_TAG") continue ;;
		esac
		push_image "$tag"
	done
	for tag in "${TAGS[@]}"; do
		case "$tag" in
			latest|"$PUBLISH_DEV_TAG") push_image "$tag" ;;
		esac
	done
fi

# --- summary ----------------------------------------------------------------
digest_of() {
	case "$ENGINE" in
		podman) "$ENGINE" image inspect --format '{{.Digest}}' "${IMAGE}:$1" 2>/dev/null || true ;;
		docker) "$ENGINE" image inspect --format '{{index .RepoDigests 0}}' "${IMAGE}:$1" 2>/dev/null || true ;;
		*) : ;;
	esac
}

printf '\nimage: %s\n' "$IMAGE"
for tag in "${TAGS[@]}"; do
	printf '  %s:%s' "$IMAGE" "$tag"
	if [ "$PUSH" -eq 1 ]; then
		digest="$(digest_of "$tag")"
		[ -n "$digest" ] && printf '  %s' "$digest"
	fi
	printf '\n'
done
