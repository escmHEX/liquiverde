# syntax=docker/dockerfile:1
FROM node:22.23.2-bookworm-slim AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS toolchain

RUN npm install --global pnpm@11.25.0

FROM toolchain AS manifests

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/shared/package.json packages/shared/

FROM manifests AS dependencies

RUN --mount=type=cache,id=liquiverde-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter @liquiverde/backend... install --frozen-lockfile --store-dir /pnpm/store

FROM dependencies AS source

COPY packages/shared packages/shared
COPY backend backend
COPY infrastructure/backend-entrypoint.sh /usr/local/bin/liquiverde-entrypoint
RUN sed -i 's/\r$//' /usr/local/bin/liquiverde-entrypoint \
    && chmod 0755 /usr/local/bin/liquiverde-entrypoint \
    && pnpm prisma:generate

FROM toolchain AS init-db

COPY --from=source /app /app
COPY --from=source /usr/local/bin/liquiverde-entrypoint /usr/local/bin/liquiverde-entrypoint
WORKDIR /app/backend
USER node
ENTRYPOINT ["liquiverde-entrypoint"]
CMD ["sh", "-ec", "pnpm db:deploy && pnpm db:seed"]

FROM source AS build

RUN pnpm --dir backend build \
    && cd backend \
    && cp -a "$(node -p 'require("node:path").dirname(require.resolve(".prisma/client/default", { paths: [require.resolve("@prisma/client")] }))')" /generated-prisma-client

FROM manifests AS production-deps

RUN --mount=type=cache,id=liquiverde-pnpm,target=/pnpm/store,sharing=locked \
    pnpm --filter @liquiverde/backend... install --prod --frozen-lockfile --store-dir /pnpm/store

# Replace the postinstall stub with the client compiled against this schema.
COPY --from=build /generated-prisma-client /generated-prisma-client
RUN cd backend \
    && cp -a /generated-prisma-client/. "$(node -p 'require("node:path").dirname(require.resolve(".prisma/client/default", { paths: [require.resolve("@prisma/client")] }))')/"

FROM base AS api

# Copy the virtual store and backend links together, including Prisma's generated client.
COPY --from=production-deps /app/node_modules /app/node_modules
COPY --from=production-deps /app/backend/node_modules /app/backend/node_modules
COPY --from=build /app/backend/dist /app/backend/dist
COPY --from=build /app/packages/shared /app/packages/shared
COPY --from=build /usr/local/bin/liquiverde-entrypoint /usr/local/bin/liquiverde-entrypoint

ENV NODE_ENV=production PORT=3000
WORKDIR /app/backend
USER node
EXPOSE 3000
ENTRYPOINT ["liquiverde-entrypoint"]
CMD ["node", "dist/main.js"]
