import { RefreshCw, WifiOff } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';

export default function ConnectionBanner() {
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const joinedName = useChatStore((s) => s.joinedName);
  const reconnectWorkspace = useChatStore((s) => s.reconnectWorkspace);

  if (connectionStatus === 'connected' || connectionStatus === 'connecting') {
    return null;
  }

  const isReconnecting = connectionStatus === 'reconnecting';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 border-b px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-xs font-medium flex items-center justify-center gap-2 ${
        isReconnecting
          ? 'bg-[#FEF9EC] border-[#EED691] text-[#7A5608] dark:bg-[#2A2210] dark:border-[#5C4716] dark:text-[#FCD34D]'
          : 'bg-[#FEF2F2] border-[#F5C2BE] text-[#991B1B] dark:bg-[#2C1515] dark:border-[#5E2323] dark:text-[#FCA5A5]'
      }`}
    >
      {isReconnecting ? (
        <>
          <RefreshCw
            size={14}
            strokeWidth={1.75}
            className="shrink-0 text-[#B98713] dark:text-[#EAB308] animate-spin"
          />
          <span>Connection lost. Reconnecting automatically…</span>
        </>
      ) : (
        <>
          <WifiOff
            size={14}
            strokeWidth={1.75}
            className="shrink-0 text-[#DF2616] dark:text-[#F87171]"
          />
          <span>Disconnected from server.</span>
          {joinedName && (
            <button
              type="button"
              onClick={reconnectWorkspace}
              className="ml-1 underline underline-offset-2 font-semibold hover:opacity-80 cursor-pointer"
            >
              Reconnect
            </button>
          )}
        </>
      )}
    </div>
  );
}
