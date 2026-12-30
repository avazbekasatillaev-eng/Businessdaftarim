import { Component, ErrorInfo, ReactNode } from 'react';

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
      message: error.message || 'Kutilmagan xatolik yuz berdi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-md w-full bg-[var(--card)] border border-[var(--line)] rounded-2xl p-6 text-center shadow-sm">
            <h2 className="text-xl font-bold text-[var(--main)] mb-2">Xatolik yuz berdi</h2>
            <p className="text-sm text-[var(--mute)] mb-4">
              Ma’lumotlarni yuklashda muammo bo‘ldi. Sahifani qayta ochib ko‘ring.
            </p>
            <button
              type="button"
              className="p w-full"
              onClick={() => window.location.reload()}
            >
              Qayta yuklash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
