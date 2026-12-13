FROM node:24-slim AS builder
WORKDIR /app

COPY package*.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/

RUN npm --prefix server ci --no-audit --no-fund && \
    npm --prefix client ci --no-audit --no-fund

COPY server ./server
COPY client ./client

RUN npm --prefix server run build && \
    npm --prefix client run build

FROM node:24-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_PATH=/data/renewflow.db

COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

RUN mkdir -p /data
EXPOSE 3001

CMD ["node", "server/dist/index.js"]
