import { onRequest as applySecurityHeaders } from "../../functions/_middleware";
import { onRequestGet as health } from "../../functions/api/health";
import { onRequestGet as jobs } from "../../functions/api/jobs";
import { onRequestPost as login } from "../../functions/api/auth/login";
import { onRequestPost as logout } from "../../functions/api/auth/logout";
import { onRequestGet as session } from "../../functions/api/auth/session";
import { onRequestPost as otpRequest } from "../../functions/api/auth/otp/request";
import { onRequestPost as otpVerify } from "../../functions/api/auth/otp/verify";
import { onRequestPost as notificationPreview } from "../../functions/api/notifications/preview";
import { onRequestPost as notificationSend } from "../../functions/api/notifications/send";
import { onRequestPost as notificationTest } from "../../functions/api/notifications/test";
import { jsonResponse, type AuthEnv, type PagesFunction } from "../../functions/_shared/auth";

type WorkerEnv = AuthEnv & {
  ASSETS: { fetch(request: Request): Promise<Response> };
};

const routes: Record<string, PagesFunction<AuthEnv>> = {
  "GET /api/health": health,
  "GET /api/jobs": jobs,
  "GET /api/auth/session": session,
  "POST /api/auth/login": login,
  "POST /api/auth/logout": logout,
  "POST /api/auth/otp/request": otpRequest,
  "POST /api/auth/otp/verify": otpVerify,
  "POST /api/notifications/preview": notificationPreview,
  "POST /api/notifications/send": notificationSend,
  "POST /api/notifications/test": notificationTest,
};

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const handler = routes[`${request.method.toUpperCase()} ${url.pathname}`];
    let response: Response;

    try {
      if (handler) {
        response = await handler({ request, env });
      } else if (url.pathname.startsWith("/api/")) {
        response = jsonResponse({ error: "API route not found" }, 404);
      } else {
        response = await env.ASSETS.fetch(request);
      }
    } catch {
      response = jsonResponse({ error: "The service is temporarily unavailable. Please try again." }, 500);
    }

    return applySecurityHeaders({ next: async () => response });
  },
};
