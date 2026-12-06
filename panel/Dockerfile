FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
# Atualiza os pacotes do SO: a base node:20-alpine pode trazer CVEs com fix
# disponível — sem o upgrade, o Trivy da imagem falha (A24).
RUN apk update && apk upgrade && rm -rf /var/cache/apk/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server ./server
USER node
EXPOSE 3000
CMD ["node", "server/server.mjs"]
