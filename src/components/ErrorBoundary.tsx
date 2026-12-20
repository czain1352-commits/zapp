import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { trackAnalyticsEvent } from '../services/analyticsService';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch() {
    void trackAnalyticsEvent('client_error', 'react_boundary');
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendlyMessage = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'database'})`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--zapp-bg)] text-[var(--zapp-text)]">
          <div className="zapp-card max-w-md w-full rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-500 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-bold">Zapp hit an unexpected error</h2>
            </div>
            <p className="text-sm text-[var(--zapp-muted)] break-words">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="zapp-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Zapp
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
