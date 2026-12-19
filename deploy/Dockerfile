FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3100 \
    DB_PATH=/data/class.sqlite \
    QUESTION_DB_PATH=/data/questions.json \
    MCQ_BANK_DIR=/mcq

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY config ./config
COPY server ./server
COPY dist ./dist
COPY assets ./assets
COPY data/questions_sample.json ./data/questions_sample.json

# Drop privileges strictly to built-in non-root node user
USER node
EXPOSE 3100

CMD ["node", "server/main.js"]
