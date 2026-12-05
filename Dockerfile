# Two images: `--target api` and `--target web`.

FROM node:22-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM manifests AS dependencies
RUN npm ci --no-audit --no-fund

FROM manifests AS api-dependencies
RUN npm ci --omit=dev --workspace @exorai/api --no-audit --no-fund \
  && mkdir -p apps/api/node_modules

FROM dependencies AS api-build
COPY apps/api apps/api
RUN npm run build -w @exorai/api

FROM dependencies AS web-build
# The rewrite of /api to the API is fixed into the build.
ARG API_URL=http://api:4000
ENV API_URL=$API_URL NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
COPY apps/web apps/web
RUN mkdir -p apps/web/public && npm run build -w @exorai/web

FROM node:22-alpine AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
WORKDIR /app
COPY --from=api-dependencies /app/node_modules node_modules
COPY --from=api-dependencies /app/apps/api/node_modules apps/api/node_modules
COPY apps/api/package.json apps/api/
COPY --from=api-build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM node:22-alpine AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=web-build /app/apps/web/.next/standalone ./
COPY --from=web-build /app/apps/web/.next/static apps/web/.next/static
COPY --from=web-build /app/apps/web/public apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
