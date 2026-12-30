import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  detail: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    detail: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'Kutilmagan xatolik yuz berdi.';
    let detail = error.message;
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.operationType) {
        message = 'Ma’lumotlarni yuklashda muammo bo‘ldi.';
        detail = `${parsed.error ?? ''} (${parsed.operationType}${parsed.path ? `: ${parsed.path}` : ''})`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message, detail };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-md w-full bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center shadow-sm space-y-4">
            <h2 className="text-xl font-bold text-[var(--main)]">Xatolik yuz berdi</h2>
            <p className="text-sm text-[var(--mute)]">{this.state.message}</p>
            {this.state.detail && (
              <p className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--ink)] break-words text-left">
                {this.state.detail}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="daftar-primary-btn inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Qayta yuklash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
