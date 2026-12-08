FROM node:lts-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:stable-alpine

LABEL org.opencontainers.image.title="Armanium" \
      org.opencontainers.image.vendor="Loftux AB" \
      org.opencontainers.image.url="https://loftux.com" \
      org.opencontainers.image.licenses="Apache-2.0"

# Upstream Alfresco repository; override per deployment (compose/env).
ENV ALFRESCO_UPSTREAM=alfresco:8080
# Path the app is served under (e.g. /client/); base-path.envsh adds a missing leading or trailing slash.
ENV BASE_PATH=/
COPY --chmod=755 base-path.envsh /docker-entrypoint.d/15-base-path.envsh

# The nginx image runs envsubst on /etc/nginx/templates at startup.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Built SPA. public/app.config.json and public/theme.css are included as defaults.
# Per customer: mount over
#   /usr/share/nginx/html/app.config.json
#   /usr/share/nginx/html/theme.css
COPY --from=builder /app/dist /usr/share/nginx/html/
