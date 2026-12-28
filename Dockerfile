FROM node:24-alpine AS workspace
RUN npm install -g pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @fena/contracts build

FROM workspace AS api-build
RUN pnpm --filter @fena/api build

# One image serves the API, the worker and the migration job.
# It keeps dev tooling because migrations and the seed run from it.
FROM api-build AS api
ENV NODE_ENV=production
WORKDIR /app/apps/api
USER node
CMD ["node", "dist/main.js"]

FROM workspace AS web-build
RUN pnpm --filter @fena/web build

FROM nginx:1-alpine AS web
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/apps/web/dist /usr/share/nginx/html
