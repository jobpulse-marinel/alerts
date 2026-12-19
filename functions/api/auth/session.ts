import {
  hasAuthConfig,
  hasValidSession,
  jsonResponse,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!hasAuthConfig(env)) return jsonResponse({ error: "Login security is not configured" }, 503);
  try {
    return jsonResponse({ authenticated: await hasValidSession(request, env.SESSION_SECRET, env.AUTH_KV) });
  } catch {
    return jsonResponse({ error: "Session verification is temporarily unavailable" }, 503);
  }
};
