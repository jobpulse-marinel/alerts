import { hasAuthConfig, resolveAuthEnv, jsonResponse, type AuthEnv, type PagesFunction } from "../_shared/auth";
import { getSmtpReadiness, hasSmtpConfig } from "../_shared/smtp";
import { SOURCE_URLS } from "./jobs";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ env }) => {
  const authEnv = await resolveAuthEnv(env);
  const sessionSecretReady = Boolean(env.SESSION_SECRET && env.SESSION_SECRET.length >= 32);
  const authReadiness = {
    adminEmail: Boolean(env.ADMIN_EMAIL?.trim()),
    adminPassword: Boolean(env.ADMIN_PASSWORD),
    sessionSecret: sessionSecretReady,
    turnstileSecret: Boolean(env.TURNSTILE_SECRET_KEY),
    authKv: Boolean(env.AUTH_KV),
  };
  const emailReadiness = getSmtpReadiness(env);

  return jsonResponse({
    ok: true,
    remoteOnly: true,
    sourcesCount: Object.keys(SOURCE_URLS).length,
    authConfigured: hasAuthConfig(authEnv),
    authReadiness,
    emailConfigured: hasSmtpConfig(env),
    emailReadiness,
    otpConfigured: Boolean(env.AUTH_KV && sessionSecretReady && hasSmtpConfig(env)),
    kvBound: {
      auth: Boolean(env.AUTH_KV),
      jobsCache: Boolean(env.JOBS_CACHE_KV),
    },
    timestamp: new Date().toISOString(),
  });
};
