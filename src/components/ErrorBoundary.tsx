import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tak terduga pada tampilan ini.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary${this.props.scope ? `:${this.props.scope}` : ''}]`, error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.compact) {
      return (
        <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-[#0e1117] border border-red-200/80 dark:border-red-900/50">
          <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400 mb-2" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Panel {this.props.scope || 'ini'} mengalami kendala
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-sm break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Muat ulang panel</span>
          </button>
        </div>
      );
    }

    return (
      <div className="min-h-screen w-screen flex items-center justify-center p-6 bg-[#f6f5f0] dark:bg-[#0c0d0e] text-slate-900 dark:text-slate-100">
        <div className="max-w-md w-full bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
              Ada kendala pada aplikasi
            </h1>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 break-words leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Coba lagi</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Muat ulang halaman
            </button>
          </div>
        </div>
      </div>
    );
  }
}
