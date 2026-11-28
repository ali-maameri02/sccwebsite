FROM node:22-bookworm-slim AS frontend-build
WORKDIR /app

COPY package.json package-lock.json ./
COPY ai-preneur-frontend/package.json ai-preneur-frontend/package-lock.json ./ai-preneur-frontend/
RUN npm ci && npm --prefix ai-preneur-frontend ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public
COPY ai-preneur-frontend ./ai-preneur-frontend
RUN npm run build && npm --prefix ai-preneur-frontend run build

FROM nginx:stable-alpine
COPY --from=frontend-build /app/dist /usr/share/nginx/html/club
COPY --from=frontend-build /app/ai-preneur-frontend/dist /usr/share/nginx/html/ai-preneur
COPY docker/nginx/sites.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/site-routes.inc /etc/nginx/site-routes.inc
EXPOSE 8080 8081
