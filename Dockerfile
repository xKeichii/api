FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY docs ./docs
RUN npm run build

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/docs ./docs
COPY migrations ./migrations

RUN mkdir -p /app/reports && chown node:node /app/reports
USER node
EXPOSE 8080

CMD ["node", "dist/server.js"]