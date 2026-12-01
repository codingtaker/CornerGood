# The web app (Next.js). Built from the repository root:
#   docker build -f deploy/web.Dockerfile .
FROM node:22-bookworm-slim AS build

WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
RUN npm ci --workspace @cornergood/web --include-workspace-root

COPY apps/web apps/web

# Read at build time: the /api/v1 forwarding (next.config.ts) and the map
# tiles, whose host also enters the Content-Security-Policy.
ARG API_URL=http://api:3001/api/v1
ARG NEXT_PUBLIC_MAP_TILES_URL=
ENV API_URL=$API_URL \
    NEXT_PUBLIC_MAP_TILES_URL=$NEXT_PUBLIC_MAP_TILES_URL
RUN npm run build --workspace @cornergood/web

# Only the standalone server and its files: no sources, no dev tools.
FROM node:22-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
ARG API_URL=http://api:3001/api/v1
ENV API_URL=$API_URL

COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
