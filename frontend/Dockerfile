FROM node:22-alpine AS build

WORKDIR /app

RUN npm install --global npm@11.19.1

# Instalación reproducible a partir del lockfile.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
