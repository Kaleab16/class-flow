import { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWA.ts';
import { Button, Dialog } from '../ui/Primitives.tsx';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant="secondary"
        size={compact ? 'sm' : 'md'}
        onClick={install}
        className="w-full justify-start"
      >
        <Download className="h-4 w-4 shrink-0 text-[#EA580C]" />
        <span>Install ClassFlow</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant="secondary"
          size={compact ? 'sm' : 'md'}
          onClick={() => setShowIOSGuide(true)}
          className="w-full justify-start"
        >
          <Download className="h-4 w-4 shrink-0 text-[#EA580C]" />
          <span>Install on iOS</span>
        </Button>

        <Dialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install ClassFlow on iPhone or iPad"
          footer={
            <Button variant="primary" onClick={() => setShowIOSGuide(false)}>
              Done
            </Button>
          }
        >
          <ol className="space-y-2.5 text-sm leading-relaxed text-[#66615B]">
            <li>1. Tap the <strong className="text-[#111111]">Share</strong> icon in Safari’s toolbar.</li>
            <li>2. Scroll down and select <strong className="text-[#111111]">Add to Home Screen</strong>.</li>
            <li>3. Confirm <strong className="text-[#111111]">Add</strong> to launch ClassFlow in standalone mode.</li>
          </ol>
        </Dialog>
      </>
    );
  }

  return null;
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-800" />
        <span>
          Offline — Viewing loaded session state. Submissions and edits require a live connection and will not be queued silently.
        </span>
      </div>
    </div>
  );
}
