import { hasAuthConfig, jsonResponse, type AuthEnv, type PagesFunction } from "../_shared/auth";
import { SOURCE_URLS } from "./jobs";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ env }) => {
  const sessionSecretReady = Boolean(env.SESSION_SECRET && env.SESSION_SECRET.length >= 32);
  const authReadiness = {
    adminEmail: Boolean(env.ADMIN_EMAIL?.trim()),
    adminPassword: Boolean(env.ADMIN_PASSWORD),
    sessionSecret: sessionSecretReady,
    turnstileSecret: Boolean(env.TURNSTILE_SECRET_KEY),
    authKv: Boolean(env.AUTH_KV),
  };
  const emailReadiness = {
    resendApiKey: Boolean(env.RESEND_API_KEY),
    fromAddress: Boolean(env.ALERT_FROM_EMAIL?.trim()),
  };

  return jsonResponse({
    ok: true,
    remoteOnly: true,
    sourcesCount: Object.keys(SOURCE_URLS).length,
    authConfigured: hasAuthConfig(env),
    authReadiness,
    emailConfigured: emailReadiness.resendApiKey && emailReadiness.fromAddress,
    emailReadiness,
    kvBound: {
      auth: Boolean(env.AUTH_KV),
      jobsCache: Boolean(env.JOBS_CACHE_KV),
    },
    timestamp: new Date().toISOString(),
  });
};
