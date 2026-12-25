import { Component, type ErrorInfo, type ReactNode } from "react";
import { BrandMark, RefreshIcon } from "./Icons";
import { Button } from "./ui";

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep technical details out of the UI; log only in dev tools.
    if (import.meta.env.DEV) {
      console.error("UI error boundary caught an error:", error, info);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-5 py-12 text-[var(--ink)]">
        <section
          role="alert"
          className="surface-in w-full max-w-[360px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-7 text-center"
        >
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)]">
            <BrandMark size={24} />
          </div>
          <h1 className="text-[17px] font-semibold tracking-tight text-[var(--ink)]">
            Something went wrong
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">
            Please refresh the page to continue.
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={this.handleReload}
            className="mt-5 w-full"
          >
            <RefreshIcon size="xs" />
            Reload
          </Button>
        </section>
      </main>
    );
  }
}
