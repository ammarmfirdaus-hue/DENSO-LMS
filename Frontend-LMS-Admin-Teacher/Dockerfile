FROM node:20-slim AS build

WORKDIR /app/Frontend-LMS-Admin-Teacher

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/Frontend-LMS-Admin-Teacher/dist /usr/share/nginx/html

EXPOSE 5173
