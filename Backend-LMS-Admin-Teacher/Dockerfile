# Build stage: install deps and compile native addons (bcrypt) with build tools.
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/Backend-LMS-Admin-Teacher
COPY package*.json ./
RUN npm install --no-audit --no-fund

# Runtime stage: production deps plus application code only.
FROM node:22-slim
WORKDIR /app/Backend-LMS-Admin-Teacher
COPY --from=build --chown=node:node /app/Backend-LMS-Admin-Teacher/node_modules ./node_modules
COPY --chown=node:node package*.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node database ./database
COPY --chown=node:node scripts ./scripts
USER node
EXPOSE 3001
CMD ["npm", "start"]
