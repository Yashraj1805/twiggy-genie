FROM node:22-slim
WORKDIR /app/server

COPY server/package*.json ./
RUN npm ci

COPY server/ ./
COPY dataset/ /app/dataset/

RUN npm run build

ENV DATASET_DIR=/app/dataset
ENV DB_PATH=/data/twiggy.db
ENV NODE_ENV=production

EXPOSE 4000
CMD ["npm", "run", "start"]
