type MiddlewareContext = {
  request?: Request;
  env?: { JOBPULSE_API?: { fetch(request: Request): Promise<Response> } };
  next: () => Promise<Response>;
};

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://challenges.cloudflare.com; upgrade-insecure-requests",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

export const onRequest = async ({ request, env, next }: MiddlewareContext) => {
  const pathname = request ? new URL(request.url).pathname : "";
  // Keep all application APIs on the Worker that owns the Secrets Store bindings.
  // The Pages site remains the static frontend and proxies API requests server-to-server.
  const response = pathname.startsWith("/api/") && env?.JOBPULSE_API
    ? await env.JOBPULSE_API.fetch(request!)
    : await next();
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  const nullBodyStatus = response.status === 204 || response.status === 205 || response.status === 304;
  return new Response(nullBodyStatus ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
