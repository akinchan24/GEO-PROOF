import { Component, type ErrorInfo, type PropsWithChildren } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[GeoProof] Unhandled render error:', error, info.componentStack);
  }

  private retry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-[#111827] p-6 text-[#F9FAFB]">
          <section className="max-w-md rounded-xl border border-red-800/60 bg-[#1F2937] p-6 text-center" role="alert">
            <h1 className="mb-2 text-lg font-bold">GeoProof hit an unexpected display error</h1>
            <p className="mb-5 text-sm text-slate-300">
              Retry the application to return to its initial view, or reload the page.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={this.retry}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Retry application
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
              >
                Reload page
              </button>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
