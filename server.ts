import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from "express";
import { createServer as createViteServer } from "vite";
import {
  createSessionCookie,
  hasAuthConfig,
  hasValidSession,
  type AuthEnv,
  type KVNamespaceLike,
} from "./functions/_shared/auth";
import { hasSmtpConfig, type SmtpSocket, type SmtpTransport } from "./functions/_shared/smtp";
import { onRequestPost as loginHandler } from "./functions/api/auth/login";
import { onRequestPost as logoutHandler } from "./functions/api/auth/logout";
import { onRequestPost as otpRequestHandler } from "./functions/api/auth/otp/request";
import { onRequestPost as otpVerifyHandler } from "./functions/api/auth/otp/verify";
import { onRequestGet as sessionHandler } from "./functions/api/auth/session";
import { onRequestGet as healthHandler } from "./functions/api/health";
import { onRequestGet as jobsHandler } from "./functions/api/jobs";
import { onRequestPost as previewNotifHandler } from "./functions/api/notifications/preview";
import { onRequestPost as sendNotifHandler } from "./functions/api/notifications/send";
import { onRequestPost as testNotifHandler } from "./functions/api/notifications/test";

function wrapNodeSocket(stream: net.Socket | tls.TLSSocket): SmtpSocket {
  let ended = false;
  let error: Error | null = null;
  const queue: Uint8Array[] = [];
  let waiter: {
    resolve: (chunk: Uint8Array | null) => void;
    reject: (err: Error) => void;
  } | null = null;

  const flush = () => {
    if (!waiter) return;
    if (queue.length > 0) {
      const next = queue.shift()!;
      const current = waiter;
      waiter = null;
      current.resolve(next);
    } else if (error) {
      const current = waiter;
      waiter = null;
      current.reject(error);
    } else if (ended) {
      const current = waiter;
      waiter = null;
      current.resolve(null);
    }
  };

  const onData = (buf: Buffer) => {
    queue.push(new Uint8Array(buf));
    flush();
  };
  const onEnd = () => {
    ended = true;
    flush();
  };
  const onClose = () => {
    ended = true;
    flush();
  };
  const onError = (err: Error) => {
    error = err;
    flush();
  };

  stream.on("data", onData);
  stream.on("end", onEnd);
  stream.on("close", onClose);
  stream.on("error", onError);

  const detach = () => {
    stream.off("data", onData);
    stream.off("end", onEnd);
    stream.off("close", onClose);
    stream.off("error", onError);
  };

  return {
    read() {
      if (queue.length > 0) return Promise.resolve(queue.shift()!);
      if (error) return Promise.reject(error);
      if (ended) return Promise.resolve(null);
      return new Promise<Uint8Array | null>((resolve, reject) => {
        waiter = { resolve, reject };
      });
    },
    write(chunk: Uint8Array) {
      return new Promise<void>((resolve, reject) => {
        stream.write(Buffer.from(chunk), (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    },
    startTls(serverName: string) {
      detach();
      return new Promise<SmtpSocket>((resolve, reject) => {
        const tlsSocket = tls.connect({
          socket: stream,
          servername: serverName,
          rejectUnauthorized: true,
        });
        const onSecure = () => {
          tlsSocket.off("error", onTlsErr);
          resolve(wrapNodeSocket(tlsSocket));
        };
        const onTlsErr = (err: Error) => {
          tlsSocket.off("secureConnect", onSecure);
          reject(err);
        };
        tlsSocket.once("secureConnect", onSecure);
        tlsSocket.once("error", onTlsErr);
      });
    },
    async close() {
      detach();
      try {
        stream.end();
      } catch {
        // Ignore
      }
      try {
        stream.destroy();
      } catch {
        // Ignore
      }
    },
  };
}

const nodeSmtpTransport: SmtpTransport = {
  connect({ host, port, tlsMode, timeoutMs }) {
    return new Promise<SmtpSocket>((resolve, reject) => {
      const socket =
        tlsMode === "implicit"
          ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
          : net.connect({ host, port });

      socket.setTimeout(timeoutMs);
      const readyEvent = tlsMode === "implicit" ? "secureConnect" : "connect";

      const cleanup = () => {
        socket.off(readyEvent, onReady);
        socket.off("error", onError);
        socket.off("timeout", onTimeout);
      };
      const onReady = () => {
        cleanup();
        socket.setTimeout(0);
        resolve(wrapNodeSocket(socket));
      };
      const onError = (err: Error) => {
        cleanup();
        socket.destroy();
        reject(err);
      };
      const onTimeout = () => {
        cleanup();
        socket.destroy();
        reject(new Error("SMTP connection timed out"));
      };

      socket.once(readyEvent, onReady);
      socket.once("error", onError);
      socket.once("timeout", onTimeout);
    });
  },
};

type CacheEntry = { value: string; expiresAt: number | null };

function createMemoryKV(): KVNamespaceLike {
  const store = new Map<string, CacheEntry>();
  return {
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      const expiresAt =
        options?.expirationTtl && options.expirationTtl > 0
          ? Date.now() + options.expirationTtl * 1000
          : null;
      store.set(key, { value, expiresAt });
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";
const MAX_BODY_BYTES = 64 * 1024;

const authKv = createMemoryKV();
const jobsCacheKv = createMemoryKV();

const runtimeEnv: AuthEnv & { JOBS_CACHE_KV: KVNamespaceLike } = {
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  SESSION_SECRET: process.env.SESSION_SECRET,
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
  SMTP_SERVER: process.env.SMTP_SERVER,
  SMTP_USERNAME: process.env.SMTP_USERNAME,
  SMTP_PASSWORD: process.env.SMTP_PASSWORD,
  SMTP_PORT: process.env.SMTP_PORT,
  ALERT_FROM_EMAIL: process.env.ALERT_FROM_EMAIL,
  ALERT_TO_EMAIL: process.env.ALERT_TO_EMAIL,
  AUTH_KV: authKv,
  JOBS_CACHE_KV: jobsCacheKv,
  __SMTP_TRANSPORT: nodeSmtpTransport,
};

const authConfigured = hasAuthConfig(runtimeEnv);

// Used only when auth env vars are absent so the original Pages Function handlers run unmodified.
const previewSecret = crypto.randomBytes(32).toString("base64url");
const previewAuthKv = createMemoryKV();
let cachedPreviewCookie = "";

async function getPreviewCookie(): Promise<string> {
  if (cachedPreviewCookie) {
    const checkReq = new Request("http://localhost/api/jobs", {
      headers: { Cookie: cachedPreviewCookie },
    });
    if (await hasValidSession(checkReq, previewSecret, previewAuthKv)) {
      return cachedPreviewCookie;
    }
  }
  const setCookie = await createSessionCookie(previewSecret, previewAuthKv);
  cachedPreviewCookie = setCookie.split(";")[0];
  return cachedPreviewCookie;
}

function buildRequestUrl(req: ExpressRequest): string {
  const protoHeader = req.headers["x-forwarded-proto"];
  const proto = typeof protoHeader === "string" ? protoHeader.split(",")[0].trim() : req.protocol || "http";
  const hostHeader = req.headers["x-forwarded-host"];
  const host =
    typeof hostHeader === "string"
      ? hostHeader.split(",")[0].trim()
      : req.get("host") || `localhost:${PORT}`;
  return `${proto}://${host}${req.originalUrl}`;
}

async function readRawBody(req: ExpressRequest): Promise<Uint8Array | undefined> {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error("BODY_TOO_LARGE"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on("error", reject);
  });
}

async function toWebRequest(req: ExpressRequest, extraCookie?: string): Promise<Request> {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  if (extraCookie) {
    const existing = headers.get("cookie");
    headers.set("cookie", existing ? `${existing}; ${extraCookie}` : extraCookie);
  }
  const body = await readRawBody(req);
  return new Request(buildRequestUrl(req), {
    method: req.method,
    headers,
    body: body ? Buffer.from(body) : undefined,
  });
}

async function sendWebResponse(webRes: Response, res: ExpressResponse) {
  res.status(webRes.status);
  const setCookies = typeof webRes.headers.getSetCookie === "function" ? webRes.headers.getSetCookie() : [];
  if (setCookies.length > 0) {
    res.setHeader("Set-Cookie", setCookies);
  }
  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.send(buf);
}

function getEffectiveEnv(): AuthEnv & { JOBS_CACHE_KV: KVNamespaceLike } {
  if (authConfigured) return runtimeEnv;
  return {
    ...runtimeEnv,
    SESSION_SECRET: previewSecret,
    AUTH_KV: previewAuthKv,
    JOBS_CACHE_KV: jobsCacheKv,
  };
}

async function start() {
  const app = express();
  app.set("trust proxy", true);

  app.get("/api/health", async (req, res) => {
    try {
      const webReq = await toWebRequest(req);
      const webRes = await healthHandler({ request: webReq, env: runtimeEnv });
      await sendWebResponse(webRes, res);
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  let previewSignedIn = true;
  let previewEmail = "";

  app.get("/api/auth/session", async (req, res) => {
    try {
      if (!authConfigured) {
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.json({
          authenticated: previewSignedIn,
          authConfigured: false,
          ...(previewSignedIn && previewEmail ? { email: previewEmail } : {}),
        });
        return;
      }
      const webReq = await toWebRequest(req);
      const webRes = await sessionHandler({ request: webReq, env: runtimeEnv });
      await sendWebResponse(webRes, res);
    } catch {
      res.status(500).json({ error: "Session verification failed" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      if (!authConfigured) {
        const raw = await readRawBody(req);
        let nextEmail = "";
        if (raw && raw.byteLength > 0) {
          try {
            const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)) as { email?: unknown };
            if (typeof parsed.email === "string") {
              const candidate = parsed.email.trim().toLowerCase();
              if (candidate.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
                nextEmail = candidate;
              }
            }
          } catch {
            // Keep previewEmail empty on malformed body
          }
        }
        previewSignedIn = true;
        previewEmail = nextEmail;
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.json({
          authenticated: true,
          authConfigured: false,
          ...(previewEmail ? { email: previewEmail } : {}),
        });
        return;
      }
      const webReq = await toWebRequest(req);
      const webRes = await loginHandler({ request: webReq, env: runtimeEnv });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Login request failed" });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      if (!authConfigured) {
        previewSignedIn = false;
        previewEmail = "";
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.json({ authenticated: false, authConfigured: false });
        return;
      }
      const webReq = await toWebRequest(req);
      const webRes = await logoutHandler({ request: webReq, env: runtimeEnv });
      await sendWebResponse(webRes, res);
    } catch {
      res.status(500).json({ error: "Logout request failed" });
    }
  });

  app.get("/api/jobs", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await jobsHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch {
      res.status(503).json({ error: "All remote job sources are temporarily unavailable", sources: [], jobs: [] });
    }
  });

  app.post("/api/auth/otp/request", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await otpRequestHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Could not request verification code." });
    }
  });

  app.post("/api/auth/otp/verify", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await otpVerifyHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Could not verify code." });
    }
  });

  app.post("/api/notifications/preview", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await previewNotifHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Could not render email preview." });
    }
  });

  app.post("/api/notifications/send", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await sendNotifHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Could not send notification email." });
    }
  });

  app.post("/api/notifications/test", async (req, res) => {
    try {
      const cookie = authConfigured ? undefined : await getPreviewCookie();
      const webReq = await toWebRequest(req, cookie);
      const webRes = await testNotifHandler({ request: webReq, env: getEffectiveEnv() });
      await sendWebResponse(webRes, res);
    } catch (err) {
      if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
        res.status(413).json({ error: "Request too large" });
        return;
      }
      res.status(500).json({ error: "Could not send test email." });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (isProd) {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        const template = fs.readFileSync(indexPath, "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `JobPulse server listening on http://${HOST}:${PORT} (auth=${authConfigured}, email=${hasSmtpConfig(runtimeEnv)})`,
    );
  });
}

start().catch((err) => {
  console.error("Failed to start JobPulse server:", err);
  process.exit(1);
});
