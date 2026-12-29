# Build stage: install production dependencies and compile native addons (bcrypt).
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/Backend-LMS-Admin-Teacher
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Runtime stage: production deps plus ffmpeg for adaptive HLS video transcoding.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/Backend-LMS-Admin-Teacher
COPY --from=build /app/Backend-LMS-Admin-Teacher/node_modules ./node_modules
COPY package*.json ./
COPY src ./src
COPY database ./database
COPY scripts ./scripts
RUN mkdir -p /app/Backend-LMS-Admin-Teacher/uploads && chown -R node:node /app/Backend-LMS-Admin-Teacher/uploads
USER node
EXPOSE 3001
CMD ["npm", "start"]
