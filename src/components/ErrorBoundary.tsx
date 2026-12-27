import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Something went wrong in Avni (Kisan Mitra).',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[var(--kb-bg)] text-[var(--kb-text)] flex items-center justify-center p-6">
        <div className="max-w-md w-full kb-slip-alert p-6 text-left">
          <h2 className="text-2xl text-[var(--kb-text)] mb-2">Something went wrong</h2>
          <p className="text-base text-[var(--kb-text-muted)] mb-6 break-words">
            {this.state.message.startsWith('{')
              ? 'We hit a database permission or connection error. Please reload and sign in again.'
              : this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[6px] bg-[var(--kb-primary)] text-[var(--kb-primary-ink)] font-semibold hover:bg-[var(--kb-primary-hover)] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reload app</span>
          </button>
        </div>
      </div>
    );
  }
}
