import {
  getSessionInfo,
  hasAuthConfig,
  jsonResponse,
  resolveAuthEnv,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!hasAuthConfig(authEnv)) {
    return jsonResponse(
      {
        authenticated: false,
        authConfigured: false,
        code: "auth_not_configured",
        error: "Login security is not configured",
      },
      503,
    );
  }
  try {
    const session = await getSessionInfo(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV);
    if (!session) return jsonResponse({ authenticated: false, authConfigured: true });
    return jsonResponse({
      authenticated: true,
      authConfigured: true,
      email: session.email || authEnv.ADMIN_EMAIL?.trim() || "",
      sessionExpiresAt: session.expiresAt,
    });
  } catch {
    return jsonResponse(
      {
        code: "auth_unavailable",
        error: "Session verification is temporarily unavailable",
      },
      503,
    );
  }
};
