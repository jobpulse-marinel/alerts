import { hasAuthConfig, resolveAuthEnv, jsonResponse, type AuthEnv, type PagesFunction } from "../_shared/auth";
import { getSmtpReadiness, hasSmtpConfig } from "../_shared/smtp";
import { SOURCE_URLS } from "./jobs";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ env }) => {
  const authEnv = await resolveAuthEnv(env);
  const sessionSecretReady = Boolean(authEnv.SESSION_SECRET && authEnv.SESSION_SECRET.length >= 32);
  const configuredAdmins = Object.keys(authEnv).filter((key) => /^ADMIN(?:[1-9]|10)_(?:EMAIL|PASSWORD)$/.test(key));
  const authReadiness = {
    adminEmail: Boolean(authEnv.ADMIN_EMAIL?.trim() || Array.from({ length: 10 }, (_, i) => authEnv[`ADMIN${i + 1}_EMAIL` as keyof typeof authEnv]).some((value) => typeof value === "string" && value.trim())),
    adminPassword: Boolean(authEnv.ADMIN_PASSWORD?.trim() || Array.from({ length: 10 }, (_, i) => authEnv[`ADMIN${i + 1}_PASSWORD` as keyof typeof authEnv]).some((value) => typeof value === "string" && value.trim())),
    configuredAdminSlots: Math.floor(configuredAdmins.length / 2),
    sessionSecret: sessionSecretReady,
    turnstileSecret: Boolean(authEnv.TURNSTILE_SECRET_KEY?.trim()),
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
    turnstileConfigured: Boolean(authEnv.TURNSTILE_SECRET_KEY?.trim()),
    kvBound: {
      auth: Boolean(env.AUTH_KV),
      jobsCache: Boolean(env.JOBS_CACHE_KV),
    },
    timestamp: new Date().toISOString(),
  });
};
