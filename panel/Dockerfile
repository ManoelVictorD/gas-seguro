FROM node:24.24.0-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24.24.0-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4
WORKDIR /app
ENV NODE_ENV=production
# Atualiza os pacotes do SO: a base node:20-alpine pode trazer CVEs com fix
# disponível — sem o upgrade, o Trivy da imagem falha (A24).
RUN apk update && apk upgrade && rm -rf /var/cache/apk/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server ./server
# Remove o npm do runtime: o npm empacotado na imagem base traz pacotes com
# CVEs conhecidas (tar, cross-spawn, minimatch...) e não é usado em runtime
# (só `node server/server.mjs`). Mesmo padrão dos outros repos da casa.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 3000
CMD ["node", "server/server.mjs"]
