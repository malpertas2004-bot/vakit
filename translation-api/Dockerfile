FROM golang:1.22-alpine AS free-translate-builder
RUN apk add --no-cache git
RUN git clone --depth 1 https://github.com/ismalzikri/free-translate-api.git /src/free-translate-api
WORKDIR /src/free-translate-api
RUN CGO_ENABLED=0 go build -trimpath -o /free-translate-api .

FROM node:20-alpine
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.js ./
COPY --from=free-translate-builder /free-translate-api /usr/local/bin/free-translate-api

ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "server.js"]
