import { hasAuthConfig, jsonResponse, type AuthEnv, type PagesFunction } from "../_shared/auth";
import { SOURCE_URLS } from "./jobs";

export const onRequestGet: PagesFunction<AuthEnv> = async ({ env }) => {
  return jsonResponse({
    ok: true,
    remoteOnly: true,
    sourcesCount: Object.keys(SOURCE_URLS).length,
    authConfigured: hasAuthConfig(env),
    emailConfigured: Boolean(env.RESEND_API_KEY && env.ALERT_FROM_EMAIL?.trim()),
    kvBound: {
      auth: Boolean(env.AUTH_KV),
      jobsCache: Boolean(env.JOBS_CACHE_KV),
    },
    timestamp: new Date().toISOString(),
  });
};
