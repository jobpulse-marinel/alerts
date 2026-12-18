import {
  hasAuthConfig,
  hasValidSession,
  jsonResponse,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!hasAuthConfig(env)) return jsonResponse({ error: "Login is not configured" }, 503);
  return jsonResponse({ authenticated: await hasValidSession(request, env.SESSION_SECRET) });
};
