FROM node:22-slim

WORKDIR /app/Backend-LMS-Admin-Teacher

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .

EXPOSE 3001

CMD ["npm", "start"]
