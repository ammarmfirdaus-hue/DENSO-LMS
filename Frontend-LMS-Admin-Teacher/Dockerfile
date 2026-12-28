FROM node:20-slim

WORKDIR /app/Frontend-LMS-Admin-Teacher

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

RUN npm run build && chown -R node:node /app/Frontend-LMS-Admin-Teacher

USER node

EXPOSE 5173

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "5173", "--strictPort"]
