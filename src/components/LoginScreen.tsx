import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertIcon, BrandMark, EyeIcon, EyeOffIcon, RefreshIcon } from "./Icons";
import { Button, LoadingState } from "./ui";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        action: string;
        callback: (token: string) => void;
        "expired-callback": () => void;
        "error-callback": () => void;
      }) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SITE_KEY = "0x4AAAAAAG2MZ2lo10nKXmnQ";

export interface LoginScreenProps {
  authStatus: "checking" | "signed-out" | "error";
  authErrorKind?: "network" | "setup" | "unavailable";
  authConfigured: boolean;
  onRetrySession: () => void;
  onSignedIn: (session: { email?: string; sessionExpiresAt?: number | null }) => void;
}

export function LoginScreen({
  authStatus,
  authErrorKind = "network",
  onRetrySession,
  onSignedIn,
}: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpRequired, setOtpRequired] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (authStatus !== "signed-out") return;
    let disposed = false;
    const renderWidget = () => {
      if (disposed || !window.turnstile || !turnstileContainerRef.current || turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "login",
        callback: (token) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => setTurnstileToken(""),
      });
    };

    let script = document.querySelector<HTMLScriptElement>("script[data-jobpulse-turnstile]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.jobpulseTurnstile = "true";
      document.head.appendChild(script);
    }
    script.addEventListener("load", renderWidget);
    renderWidget();

    return () => {
      disposed = true;
      script?.removeEventListener("load", renderWidget);
    };
  }, [authStatus]);

  function resetTurnstile() {
    setTurnstileToken("");
    if (turnstileWidgetIdRef.current && window.turnstile) {
      window.turnstile.reset(turnstileWidgetIdRef.current);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || (!otpRequired && !password)) {
      setError("Enter your email and password.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      if (otpRequired) {
        const verifyResponse = await fetch("/api/auth/otp/verify", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: trimmedEmail, code: otpCode, purpose: "login" }),
        });
        const verified = await verifyResponse.json() as { authenticated?: boolean; email?: string; code?: string; error?: string };
        if (verifyResponse.ok && verified.authenticated) {
          setOtpCode("");
          setPassword("");
          onSignedIn({ email: typeof verified.email === "string" ? verified.email : trimmedEmail });
          return;
        }
        setError(verified.error || "The verification code is invalid or expired.");
        return;
      }
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          turnstileToken,
        }),
      });

      resetTurnstile();

      let result: { authenticated?: boolean; otpRequired?: boolean; email?: string; sessionExpiresAt?: number; code?: string; error?: string } | null = null;
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        try {
          result = (await response.json()) as {
            authenticated?: boolean;
            otpRequired?: boolean;
            email?: string;
            sessionExpiresAt?: number;
            code?: string;
            error?: string;
          };
        } catch {
          result = null;
        }
      }

      if (response.ok && result?.otpRequired) {
        setOtpRequired(true);
        setPassword("");
        setError("");
        return;
      }

      if (response.ok && result?.authenticated) {
        setPassword("");
        setError("");
        onSignedIn({
          email: typeof result.email === "string" ? result.email : undefined,
          sessionExpiresAt:
            typeof result.sessionExpiresAt === "number" ? result.sessionExpiresAt : null,
        });
        return;
      }

      if (result?.code === "auth_not_configured") {
        setError("Sign-in isn't ready yet for this deployment.");
      } else if (response.status === 401) {
        setError("Incorrect email or password.");
      } else if (response.status === 429) {
        setError("Too many attempts. Please wait 15 minutes and try again.");
      } else if (response.status === 400 || response.status === 403) {
        setError(result?.error || "The sign-in request was rejected.");
      } else {
        setError(result?.error || "Unable to sign in right now. Please try again.");
      }

    } catch {
      resetTurnstile();
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = !busy && Boolean(email.trim()) && (otpRequired ? /^\d{6}$/.test(otpCode) : Boolean(password) && Boolean(turnstileToken));

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-[max(1rem,env(safe-area-inset-left))] pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(3.5rem+env(safe-area-inset-top))] text-[var(--ink)] sm:px-6">
      <div className="w-full max-w-[400px]">
        {/* Brand lockup */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <BrandMark
              size={30}
              className={authStatus === "checking" || busy ? "brand-pulse" : ""}
            />
            <span className="text-[20px] font-semibold tracking-tight text-[var(--ink)]">
              JobPulse
            </span>
          </div>
          <p className="mt-1.5 text-[13px] text-[var(--faint)]">
            Remote job feed &amp; alerts
          </p>
        </div>

        {/* Card */}
        <section
          aria-label="Account sign in"
          className="surface-in rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7"
        >
          {authStatus === "checking" ? (
            <LoadingState label="Loading JobPulse..." className="py-7" />
          ) : authStatus === "error" ? (
            <div className="py-2 text-center">
              <div className="mx-auto mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]">
                <AlertIcon size="md" />
              </div>
              <h1 className="text-[17px] font-semibold tracking-tight text-[var(--ink)]">
                {authErrorKind === "setup"
                  ? "Sign-in isn't ready yet"
                  : authErrorKind === "unavailable"
                    ? "Sign-in is temporarily unavailable"
                    : "Couldn't open JobPulse"}
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
                {authErrorKind === "setup"
                  ? "Production login is not configured. In Cloudflare Pages → alerts → Settings → Variables and Secrets → Production, configure one or more administrator pairs (ADMIN1_EMAIL / ADMIN1_PASSWORD through ADMIN10_EMAIL / ADMIN10_PASSWORD), SESSION_SECRET (at least 32 characters), AUTH_KV. Save, then deploy again."
                  : authErrorKind === "unavailable"
                    ? "The sign-in service is temporarily unavailable. Please wait a moment and try again."
                    : "The sign-in service could not be reached. Check your connection and retry."}
              </p>
              <Button
                variant="primary"
                size="md"
                className="mt-5 w-full"
                onClick={onRetrySession}
              >
                <RefreshIcon size="xs" />
                Try again
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink)]">
                  Sign in
                </h1>
                <p className="mt-1 text-[13px] text-[var(--muted)]">
                  Sign in with your assigned administrator email and password.
                </p>
              </div>

              <form className="space-y-4" onSubmit={handleSubmit} noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[13px] font-medium text-[var(--ink)]"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    required
                    maxLength={320}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="you@company.com"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[14px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[13px] font-medium text-[var(--ink)]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="go"
                      required
                      maxLength={1024}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError("");
                      }}
                      placeholder="Enter your password"
                      className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-10 text-[14px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--faint)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25"
                    >
                      {showPassword ? <EyeOffIcon size="sm" /> : <EyeIcon size="sm" />}
                    </button>
                  </div>
                </div>

                {otpRequired && (
                  <div>
                    <label htmlFor="login-otp" className="block text-[13px] font-medium text-[var(--ink)]">Email verification code</label>
                    <input
                      id="login-otp"
                      name="otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[14px] tracking-[0.25em] text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                    />
                    <p className="mt-1.5 text-[12px] text-[var(--muted)]">We emailed a 6-digit code to {email.trim()}. It expires shortly.</p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setOtpRequired(false); setOtpCode(""); setError(""); }}
                      className="mt-2 text-[12px] font-medium text-[var(--ink)] underline underline-offset-2"
                    >
                      Start over or get a new code
                    </button>
                  </div>
                )}


                <div className={otpRequired ? "hidden" : "space-y-1"}>
                  <div ref={turnstileContainerRef} className="relative z-0 flex min-h-[65px] w-full items-center justify-center scroll-mt-[calc(1rem+env(safe-area-inset-top))]" aria-label="Security verification" />
                  {!turnstileToken && <p className="text-center text-[11px] text-[var(--muted)]">Complete the security check to continue.</p>}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="expand-in flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/90 px-3 py-2.5 text-[13px] leading-snug text-[var(--danger)]"
                  >
                    <AlertIcon size="sm" className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!canSubmit}
                  className="mt-1 w-full"
                >
                  {busy && <RefreshIcon size="xs" className="animate-spin" />}
                  {busy ? "Signing in..." : otpRequired ? "Verify and sign in" : "Continue"}
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
