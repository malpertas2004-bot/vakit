FROM golang:1.22-alpine AS free-translate-builder
RUN apk add --no-cache git
RUN git clone --depth 1 https://github.com/ismalzikri/free-translate-api.git /src/free-translate-api
WORKDIR /src/free-translate-api
# Upstream gtranslate uses http.Get through http.DefaultClient. Give it a
# finite timeout that matches the Node bridge instead of letting the caller
# abort before the Go request can complete.
RUN sed -i '/"net\/http"/a\	"time"' main.go \
 && sed -i '/func main() {/a\	http.DefaultClient.Timeout = 20 * time.Second' main.go \
 && gofmt -w main.go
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
