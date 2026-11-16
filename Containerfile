# syntax=docker/dockerfile:1
# Activity+ container image: Docker and Podman compatible.
#
#   podman build -f Containerfile -t activityplus .
#   podman run --rm -p 3000:3000 \
#     -e PUBLIC_ORIGIN=https://plus.example.org \
#     -e PUBLIC_ACTIVITYPLUS_VIDEO_PROVIDERS=meet.example.org \
#     activityplus
#
# The runtime is a stateless SvelteKit Node server: it serves the client app
# and the `/config.json` deployment-config endpoint. It stores no user data and
# sets no cookies (all user state lives in the browser's localStorage), so no
# consent banner is required.

# --- Build stage: install dependencies and produce the SvelteKit Node build ---
FROM docker.io/oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
# Short commit hash shown next to the version in Settings > About. Only
# Scripts/publish-image.sh sets it, and only for develop images; .git is not in
# the build context, so the build cannot read it itself.
ARG BUILD_COMMIT=""
RUN BUILD_COMMIT="$BUILD_COMMIT" bun run build

# --- Production dependencies only ---
FROM docker.io/oven/bun:1 AS prod-deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# --- Runtime stage: minimal Node image running the stateless server ---
FROM docker.io/node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY --from=build /app/package.json ./package.json

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
	CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1

CMD ["node", "build/index.js"]
