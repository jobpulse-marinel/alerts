import {
  clearSessionCookie,
  isSameOrigin,
  jsonResponse,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request }) => {
  if (!isSameOrigin(request)) return jsonResponse({ error: "Request not allowed" }, 403);
  return jsonResponse({ authenticated: false }, 200, { "Set-Cookie": clearSessionCookie() });
};
