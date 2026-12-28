import {
  clearSessionCookie,
  isSameOrigin,
  jsonResponse,
  revokeSession,
  resolveAuthEnv,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!isSameOrigin(request)) return jsonResponse({ error: "Request not allowed" }, 403);
  try {
    if (authEnv.SESSION_SECRET && authEnv.AUTH_KV) await revokeSession(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV);
    return jsonResponse({ authenticated: false }, 200, { "Set-Cookie": clearSessionCookie() });
  } catch {
    return jsonResponse(
      { error: "The session could not be revoked. Please try again." },
      503,
      { "Set-Cookie": clearSessionCookie() },
    );
  }
};
