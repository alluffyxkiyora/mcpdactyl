# Build a self-contained bundle, then ship only the bundled output (tsup inlines all deps).
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsup.config.ts ./
COPY src ./src
RUN pnpm build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    MCPDACTYL_TRANSPORT=http \
    MCPDACTYL_HTTP_HOST=0.0.0.0 \
    MCPDACTYL_HTTP_PORT=3000
COPY --from=build /app/dist ./dist
EXPOSE 3000
USER node
# Set MCPDACTYL_HTTP_TOKEN and mount/seed MCPDACTYL_PANELS (or a config volume) when running.
ENTRYPOINT ["node", "dist/index.js", "--http"]
