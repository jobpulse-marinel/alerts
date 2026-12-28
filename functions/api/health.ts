import { hasAuthConfig, resolveAuthEnv, jsonResponse, type AuthEnv, type PagesFunction } from "../_shared/auth";
import { getSmtpReadiness, hasSmtpConfig } from "../_shared/smtp";
import { SOURCE_URLS } from "./jobs";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ env }) => {
  const authEnv = await resolveAuthEnv(env);
  const sessionSecretReady = Boolean(authEnv.SESSION_SECRET && authEnv.SESSION_SECRET.length >= 32);
  const authReadiness = {
    adminEmail: Boolean(authEnv.ADMIN1_EMAIL?.trim() || authEnv.ADMIN_EMAIL?.trim()),
    adminPassword: Boolean(authEnv.ADMIN1_PASSWORD || authEnv.ADMIN_PASSWORD),
    sessionSecret: sessionSecretReady,
    turnstileSecret: Boolean(authEnv.TURNSTILE_SECRET_KEY),
    authKv: Boolean(env.AUTH_KV),
  };
  const emailReadiness = getSmtpReadiness(authEnv);

  return jsonResponse({
    ok: true,
    remoteOnly: true,
    sourcesCount: Object.keys(SOURCE_URLS).length,
    authConfigured: hasAuthConfig(authEnv),
    authReadiness,
    emailConfigured: hasSmtpConfig(authEnv),
    emailReadiness,
    otpConfigured: Boolean(env.AUTH_KV && sessionSecretReady && hasSmtpConfig(authEnv)),
    kvBound: {
      auth: Boolean(env.AUTH_KV),
      jobsCache: Boolean(env.JOBS_CACHE_KV),
    },
    timestamp: new Date().toISOString(),
  });
};
