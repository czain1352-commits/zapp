import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { trackAnalyticsEvent } from '../services/analyticsService';
import { GlassSurface } from './ui/GlassSurface';
import { NeonPillButton } from './ui/NeonPillButton';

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
          <GlassSurface variant="elevated" className="max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-500 dark:text-rose-400">
              <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold zapp-title-glow">Zapp hit an unexpected error</h2>
            </div>
            <p className="text-sm text-[var(--zapp-muted)] break-words">
              {friendlyMessage}
            </p>
            <NeonPillButton
              type="button"
              variant="primary"
              onClick={() => window.location.reload()}
              leadingIcon={<RotateCcw className="w-4 h-4" />}
            >
              Reload Zapp
            </NeonPillButton>
          </GlassSurface>
        </div>
      );
    }

    return this.props.children;
  }
}
