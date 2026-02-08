FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --production

COPY tsconfig.json ./
COPY src/ ./src/
COPY public/ ./public/

# Build (or run with tsx)
RUN npx tsx --version > /dev/null

# Create data directory for SQLite
RUN mkdir -p data

EXPOSE 3456

ENV NODE_ENV=production
ENV PORT=3456

CMD ["npx", "tsx", "src/index.ts"]
