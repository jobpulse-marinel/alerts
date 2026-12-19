import {
  clearSessionCookie,
  isSameOrigin,
  jsonResponse,
  revokeSession,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ error: "Request not allowed" }, 403);
  try {
    if (env.SESSION_SECRET && env.AUTH_KV) await revokeSession(request, env.SESSION_SECRET, env.AUTH_KV);
    return jsonResponse({ authenticated: false }, 200, { "Set-Cookie": clearSessionCookie() });
  } catch {
    return jsonResponse(
      { error: "The session could not be revoked. Please try again." },
      503,
      { "Set-Cookie": clearSessionCookie() },
    );
  }
};
