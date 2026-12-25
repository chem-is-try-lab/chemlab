# Stage 1: Build Vite client bundle directly from GitHub source
FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY client ./client
COPY config ./config
RUN npm run build

# Stage 2: Production runtime image (non-root, self-contained)
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3100 \
    DB_PATH=/data/class.sqlite \
    QUESTION_DB_PATH=/data/questions.json \
    MCQ_BANK_DIR=/app/mcq_bank

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY config ./config
COPY server ./server
COPY client/src/pathing.js ./client/src/pathing.js
COPY assets ./assets
COPY mcq_bank ./mcq_bank
COPY data/questions_sample.json ./data/questions_sample.json
COPY data/daily_challenge_questions.json ./data/daily_challenge_questions.json
COPY deploy/cloud-entrypoint.sh ./deploy/cloud-entrypoint.sh

RUN mkdir -p /data && chown -R node:node /data /app/deploy/cloud-entrypoint.sh && chmod +x /app/deploy/cloud-entrypoint.sh

# Drop privileges strictly to built-in non-root node user
USER node
EXPOSE 3100

CMD ["/app/deploy/cloud-entrypoint.sh"]
