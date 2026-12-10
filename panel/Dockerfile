FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5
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
