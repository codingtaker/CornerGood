# The API (NestJS). Built from the repository root:
#   docker build -f deploy/api.Dockerfile .
# One stage on purpose: the image keeps the TypeScript sources and ts-node,
# so the commands of the README (db:migrate, db:app-role, db:seed,
# admin:create, admin:recover) run inside it like on a workstation.
FROM node:22-bookworm-slim

WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

# Dependencies first: this layer is reused while the lockfile is unchanged.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @cornergood/api --include-workspace-root \
  && npm cache clean --force

COPY apps/api apps/api
RUN npm run build --workspace @cornergood/api

# Photos live in a volume mounted here (MEDIA_DIR), written by the API only.
RUN mkdir -p /data/media && chown node:node /data/media

ENV NODE_ENV=production \
    API_PORT=3001 \
    MEDIA_DIR=/data/media
WORKDIR /app/apps/api
USER node
EXPOSE 3001
CMD ["node", "dist/main"]
