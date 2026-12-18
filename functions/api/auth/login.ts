import {
  constantTimeEqual,
  createSessionCookie,
  hasAuthConfig,
  isSameOrigin,
  jsonResponse,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ error: "Request not allowed" }, 403);
  if (!hasAuthConfig(env)) return jsonResponse({ error: "Login is not configured" }, 503);
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonResponse({ error: "Expected JSON request" }, 415);
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? 0);
  if (contentLength > 4096) return jsonResponse({ error: "Request too large" }, 413);

  const reader = request.body?.getReader();
  if (!reader) return jsonResponse({ error: "Invalid request" }, 400);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 4096) {
        await reader.cancel();
        return jsonResponse({ error: "Request too large" }, 413);
      }
      chunks.push(value);
    }
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bodyBytes));
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  if (!body || typeof body !== "object") return jsonResponse({ error: "Invalid request" }, 400);
  const { email, password, turnstileToken } = body as { email?: unknown; password?: unknown; turnstileToken?: unknown };
  if (typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length > 1024) {
    return jsonResponse({ error: "Invalid email or password" }, 400);
  }

  if (typeof turnstileToken !== "string" || !turnstileToken || turnstileToken.length > 2048) {
    return jsonResponse({ error: "Complete the security verification and try again" }, 400);
  }
  if (!env.TURNSTILE_SECRET_KEY) return jsonResponse({ error: "Security verification is not configured" }, 503);

  let verification: { success?: boolean; hostname?: string; action?: string };
  try {
    const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        secret: env.TURNSTILE_SECRET_KEY,
        response: turnstileToken,
        remoteip: request.headers.get("CF-Connecting-IP") ?? undefined,
      }),
    });
    if (!verifyResponse.ok) return jsonResponse({ error: "Security verification is temporarily unavailable" }, 503);
    verification = await verifyResponse.json() as { success?: boolean; hostname?: string; action?: string };
  } catch {
    return jsonResponse({ error: "Security verification is temporarily unavailable" }, 503);
  }
  const requestHostname = new URL(request.url).hostname;
  if (!verification.success || verification.hostname !== requestHostname || verification.action !== "login") {
    return jsonResponse({ error: "Security verification failed. Please try again." }, 403);
  }

  const emailMatches = constantTimeEqual(email.trim().toLowerCase(), env.ADMIN_EMAIL.trim().toLowerCase());
  const passwordMatches = constantTimeEqual(password, env.ADMIN_PASSWORD);
  if (!emailMatches || !passwordMatches) return jsonResponse({ error: "Incorrect email or password" }, 401);

  return jsonResponse(
    { authenticated: true },
    200,
    { "Set-Cookie": await createSessionCookie(env.SESSION_SECRET) },
  );
};
