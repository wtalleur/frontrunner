# syntax=docker/dockerfile:1.7
# One multi-stage build for every app. Pick an app with --target api|worker|web.

ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
# Browser-visible config is baked into the static web build.
ARG VITE_GOOGLE_MAPS_API_KEY=""
ARG VITE_GOOGLE_MAPS_MAP_ID=""
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID
RUN pnpm turbo run build
# Self-contained production installs for each Node app.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @frontrunner/api deploy --prod --legacy /out/api && \
    pnpm --filter @frontrunner/worker deploy --prod --legacy /out/worker

FROM ${NODE_IMAGE} AS node-runtime
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
# OpenSSL for Prisma's schema engine, which the migration job runs from the API image.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
USER node

FROM node-runtime AS api
COPY --from=build --chown=node:node /out/api /app
EXPOSE 3000
CMD ["node", "dist/main.js"]

FROM node-runtime AS worker
COPY --from=build --chown=node:node /out/worker /app
CMD ["node", "dist/worker.js"]

FROM nginxinc/nginx-unprivileged:1.30-alpine AS web
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY infra/docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
