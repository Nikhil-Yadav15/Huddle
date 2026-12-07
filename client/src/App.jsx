import { useEffect, useState } from 'react';
import { initSocketListeners } from './lib/socket.js';
import { useChatStore } from './store/useChatStore.js';
import ConnectionBanner from './components/ConnectionBanner.jsx';
import JoinScreen from './components/JoinScreen.jsx';
import WorkspaceHeader from './components/WorkspaceHeader.jsx';
import ParticipantsPanel from './components/ParticipantsPanel.jsx';
import ChatWindow from './components/ChatWindow.jsx';
import NoChat from './components/NoChat.jsx';

export default function App() {
  const me = useChatStore((s) => s.me);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const markActiveChatRead = useChatStore((s) => s.markActiveChatRead);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    initSocketListeners(useChatStore);

    const handleVisibilityOrFocus = () => {
      markActiveChatRead();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [markActiveChatRead]);

  useEffect(() => {
    if (!me) {
      setSearchQuery('');
    }
  }, [me]);

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-[var(--color-surface)] text-[var(--color-text-primary)]">
      {me && <ConnectionBanner />}

      {!me ? (
        <JoinScreen />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <WorkspaceHeader
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />

          <div className="flex-1 min-h-0 px-2.5 sm:px-5 pb-2.5 sm:pb-4 flex">
            <main
              style={{ boxShadow: 'var(--shadow-card)' }}
              className="flex-1 min-h-0 flex rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden"
            >
              <div
                className={
                  activeChatId
                    ? 'hidden md:flex md:w-72 lg:w-80 md:shrink-0 min-h-0'
                    : 'flex w-full md:w-72 lg:w-80 md:shrink-0 min-h-0'
                }
              >
                <ParticipantsPanel searchQuery={searchQuery} />
              </div>

              <div
                className={
                  activeChatId
                    ? 'flex flex-1 min-w-0 min-h-0 flex-col'
                    : 'hidden md:flex md:flex-1 md:min-w-0 md:min-h-0 md:flex-col'
                }
              >
                {activeChatId ? <ChatWindow /> : <NoChat />}
              </div>
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
