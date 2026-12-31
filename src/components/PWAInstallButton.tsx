import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button type="button" className="p w-full" onClick={() => void install()}>
        📲 Ilova sifatida o‘rnatish
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" className="w-full" onClick={() => setShowIOSGuide(true)}>
          📲 iPhone ga o‘rnatish
        </button>
        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(0,0,0,0.6)' }}
            onClick={() => setShowIOSGuide(false)}
          >
            <div className="card2 max-w-xs w-full" onClick={(e) => e.stopPropagation()}>
              <b className="block text-[15px] mb-2">iPhone / iPad ga o‘rnatish</b>
              <small className="block mb-3">
                1. Safari pastidagi <b>Ulashish (Share)</b> tugmasini bosing.
                <br />
                2. Pastga tushib <b>«Ekranga qo‘shish» (Add to Home Screen)</b> ni tanlang.
              </small>
              <button type="button" className="p w-full" onClick={() => setShowIOSGuide(false)}>
                Tushunarli
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
