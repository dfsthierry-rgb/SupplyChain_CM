import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let errorMessage = this.state.error?.message || 'An unexpected error occurred.';
      let errorDetails = null;

      try {
        // Try to parse as FirestoreErrorInfo
        const parsed = JSON.parse(errorMessage);
        if (parsed.operationType) {
          errorMessage = `Database Error: Failed to ${parsed.operationType} at path ${parsed.path || 'unknown'}.`;
          errorDetails = parsed.error;
        }
      } catch (e) {
        // Not a JSON string, use as is
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900 p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-800 shadow rounded-lg p-6 border border-slate-100 dark:border-slate-700">
            <h2 className="text-2xl font-bold text-red-600 dark:text-red-400 mb-4">Oops, something went wrong</h2>
            <p className="text-slate-700 dark:text-slate-300 mb-4">{errorMessage}</p>
            {errorDetails && (
              <div className="bg-slate-100 dark:bg-slate-900/50 p-3 rounded text-sm font-mono text-slate-800 dark:text-slate-200 break-words border border-slate-200 dark:border-slate-700">
                {errorDetails}
              </div>
            )}
            <button
              className="mt-6 w-full bg-blue-600 dark:bg-blue-500 text-white py-2 px-4 rounded hover:bg-blue-700 dark:hover:bg-blue-600 transition"
              onClick={() => window.location.reload()}
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}
