# syntax=docker/dockerfile:1
FROM node:22.23.2-bookworm-slim AS build

WORKDIR /app
RUN npm install --global pnpm@11.25.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=liquiverde-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter @liquiverde/frontend... install --frozen-lockfile --store-dir /pnpm/store

COPY packages/shared packages/shared
COPY frontend frontend
RUN pnpm --dir frontend build \
    && find /app/frontend/dist -type f -name '*.map' -delete

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03

COPY infrastructure/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
