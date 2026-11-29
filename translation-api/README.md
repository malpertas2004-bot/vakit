# Vakit translation bridge

The GitHub Pages site is static, so the two requested translation projects need a server-side runtime. This service runs both providers behind one endpoint:

1. `matheuss/google-translate-api` is tried first in Node.js.
2. If it fails, `ismalzikri/free-translate-api` is tried as the Go fallback on the same container.

## Deploy once with Render

1. Open the Render Blueprint deployment page for this repository:
   https://render.com/deploy?repo=https://github.com/malpertas2004-bot/vakit
2. Connect the GitHub repository and deploy the `vakit-translation-api` service defined in the root `render.yaml`.
3. When the deployment is live, check:
   `https://malpertas2004-vakit-translation-api.onrender.com/health`

The Vakit site already calls:
`https://malpertas2004-vakit-translation-api.onrender.com/translate`

No browser-side API key is required. The service only allows the Vakit GitHub Pages origin by default and applies a per-IP request limit.

## Local run

The Dockerfile builds the Go fallback from the upstream `ismalzikri/free-translate-api` repository and installs the Node `google-translate-api` package. Run this directory as a Docker web service with a `PORT` environment variable. The service also needs outbound access to Google Translate.

## Request

```http
POST /translate
Content-Type: application/json

{"text":"Merhaba","from":"tr","to":"en"}
```

Successful response:

```json
{"status":true,"translatedText":"Hello","provider":"matheuss/google-translate-api"}
```

The `provider` field identifies which backend succeeded.
