FROM node:20-slim

WORKDIR /app/Frontend-LMS-Admin-Teacher

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .

EXPOSE 5173

CMD ["npx", "vite", "--host", "0.0.0.0", "--port", "5173", "--strictPort"]
