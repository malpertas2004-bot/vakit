"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { spawn } = require("node:child_process");
const translateWithMatheuss = require("google-translate-api");

const app = express();
const PORT = Number(process.env.PORT || 8080);
const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || "https://malpertas2004-bot.github.io")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean)
);

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use((req, res, next) => {
  const origin = req.get("origin");
  let allowed = !origin || ALLOWED_ORIGINS.has(origin);

  // Permit GitHub Pages project origins while still denying unrelated sites.
  if (origin && !allowed) {
    try {
      const parsed = new URL(origin);
      allowed = parsed.protocol === "https:" &&
        (parsed.hostname === "github.io" || parsed.hostname.endsWith(".github.io"));
    } catch (_) {
      allowed = false;
    }
  }

  if (!allowed) {
    return res.status(403).json({ status: false, message: "Origin not allowed" });
  }

  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  res.setHeader("Access-Control-Max-Age", "86400");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "16kb", strict: true }));
app.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { status: false, message: "Too many translation requests. Please retry shortly." }
}));

let freeTranslateAvailable = false;
const freeTranslateProcess = spawn("free-translate-api", [], { stdio: "inherit" });

freeTranslateProcess.on("spawn", () => {
  freeTranslateAvailable = true;
  console.log("free-translate-api fallback started on 127.0.0.1:8000");
});
freeTranslateProcess.on("error", error => {
  freeTranslateAvailable = false;
  console.error("Could not start free-translate-api fallback:", error.message);
});
freeTranslateProcess.on("exit", code => {
  freeTranslateAvailable = false;
  console.error("free-translate-api fallback exited with code", code);
});

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function translateWithTimeout(text, options, timeoutMs = 18000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("matheuss provider timeout")), timeoutMs);
    translateWithMatheuss(text, options).then(
      result => {
        clearTimeout(timer);
        resolve(result);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function translateWithFreeApi(text, to) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:8000/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ text, to }),
        signal: AbortSignal.timeout(18000)
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.status !== true || typeof data.translatedText !== "string") {
        throw new Error(data.message || "free-translate-api returned an invalid response");
      }
      return data.translatedText;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await delay(350 * (attempt + 1));
    }
  }
  throw lastError || new Error("free-translate-api unavailable");
}

app.get("/", (_req, res) => {
  res.json({ service: "Vakit translation API", status: "running", health: "/health" });
});

app.get("/health", (_req, res) => {
  res.json({
    status: true,
    service: "Vakit translation API",
    providers: {
      matheussGoogleTranslate: true,
      ismalzikriFreeTranslate: freeTranslateAvailable
    }
  });
});

app.post("/translate", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const from = typeof req.body?.from === "string" ? req.body.from.trim().toLowerCase() : "auto";
  const to = typeof req.body?.to === "string" ? req.body.to.trim().toLowerCase() : "";

  if (!text) return res.status(400).json({ status: false, message: "Text is required" });
  if (text.length > 5000) return res.status(413).json({ status: false, message: "Text is too long" });
  if (!/^[a-z]{2,3}$/.test(to)) return res.status(400).json({ status: false, message: "A valid target language is required" });

  try {
    const result = await translateWithTimeout(text, {
      from: /^[a-z]{2,3}$/.test(from) ? from : "auto",
      to
    });
    if (typeof result?.text === "string" && result.text.trim()) {
      return res.json({
        status: true,
        translatedText: result.text,
        provider: "matheuss/google-translate-api",
        detectedLanguage: result.from?.language?.iso || null
      });
    }
    throw new Error("matheuss provider returned an empty translation");
  } catch (primaryError) {
    console.warn("matheuss provider failed; trying free-translate-api:", primaryError.message);
  }

  try {
    const translatedText = await translateWithFreeApi(text, to);
    return res.json({
      status: true,
      translatedText,
      provider: "ismalzikri/free-translate-api"
    });
  } catch (fallbackError) {
    console.error("Both translation providers failed:", fallbackError.message);
    return res.status(502).json({
      status: false,
      message: "Both translation providers are temporarily unavailable"
    });
  }
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log("Vakit translation bridge listening on port", PORT);
});

function shutdown() {
  server.close(() => process.exit(0));
  freeTranslateProcess.kill("SIGTERM");
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
