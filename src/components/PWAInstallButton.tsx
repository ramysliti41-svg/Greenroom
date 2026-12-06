import React, {useState} from 'react';
import {Download, PlusSquare, Share, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWA';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const openOrInstall = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={openOrInstall}
          className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-medium text-sm flex items-center justify-between gap-3 hover:bg-emerald-500/15 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <Download size={18} className="shrink-0" />
            <span>
              {isInstallable
                ? 'Install Greenroom App'
                : isIOS
                  ? 'Add Greenroom to iPhone Home Screen'
                  : 'Install Greenroom PWA'}
            </span>
          </span>
          <span className="text-xs text-emerald-400 font-semibold whitespace-nowrap shrink-0">
            Install
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={openOrInstall}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161B18] border border-white/[0.08] text-xs font-medium text-emerald-300 flex items-center gap-2 hover:bg-[#1D2420] transition-colors whitespace-nowrap shrink-0"
        >
          <Download size={15} />
          <span>Install</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end md:items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#101512] border border-white/[0.08] p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="text-lg font-bold tracking-tight">
                Install Greenroom on iPhone
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#98A69E] hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[#D1DBD5] leading-relaxed">
              <li className="flex items-start gap-3">
                <span className="font-mono-num text-emerald-400 font-semibold">
                  01.
                </span>
                <span>
                  Open Greenroom in <strong>Safari</strong> on your iPhone (iOS
                  requires Safari for Home Screen installation).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono-num text-emerald-400 font-semibold">
                  02.
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Tap the <Share size={15} className="inline text-emerald-400" />{' '}
                  <strong>Share</strong> button in Safari&apos;s bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono-num text-emerald-400 font-semibold">
                  03.
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Scroll down and tap{' '}
                  <PlusSquare size={15} className="inline text-emerald-400" />{' '}
                  <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-xl bg-emerald-400 text-[#04140D] font-semibold text-sm hover:bg-emerald-300 transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
