import { useEffect, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { initSocketListeners } from './lib/socket.js';
import { useChatStore } from './store/useChatStore.js';
import ConnectionBanner from './components/ConnectionBanner.jsx';
import IncomingCallBanner from './components/IncomingCallBanner.jsx';
import CallOverlay from './components/CallOverlay.jsx';
import JoinScreen from './components/JoinScreen.jsx';
import ToastBanner from './components/ToastBanner.jsx';
import WorkspaceHeader from './components/WorkspaceHeader.jsx';
import ParticipantsPanel from './components/ParticipantsPanel.jsx';
import ChatWindow from './components/ChatWindow.jsx';
import NoChat from './components/NoChat.jsx';

const BASE_DOCUMENT_TITLE = 'Huddle — Messaging Workspace';

export default function App() {
  const me = useChatStore((s) => s.me);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const markActiveChatRead = useChatStore((s) => s.markActiveChatRead);
  const setPresenceStatus = useChatStore((s) => s.setPresenceStatus);

  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);
  const pushedChatHistoryRef = useRef(false);

  useEffect(() => {
    initSocketListeners(useChatStore);

    const handleVisibilityOrFocus = () => {
      markActiveChatRead();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    const handleStorage = (e) => {
      if (
        e.key === 'huddle-theme' ||
        e.key === 'huddle-accent' ||
        e.key === 'huddle-wallpaper' ||
        e.key === null
      ) {
        useChatStore.getState().syncThemeFromSystemOrStorage();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorage);
    };
  }, [markActiveChatRead]);

  useEffect(() => {
    if (!me) {
      setSearchQuery('');
    }
  }, [me]);

  // Automatic Online / Away presence tracking (tab hidden or 2-min idle)
  useEffect(() => {
    if (!me) return;

    const IDLE_AWAY_MS = 2 * 60 * 1000;
    let idleTimer = null;

    const goOnline = () => {
      if (document.visibilityState === 'visible') {
        setPresenceStatus('online');
      }
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setPresenceStatus('away');
      }, IDLE_AWAY_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          setPresenceStatus('away');
        }, 15000);
      } else {
        goOnline();
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    for (const ev of activityEvents) {
      window.addEventListener(ev, goOnline, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibility);
    goOnline();

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      for (const ev of activityEvents) {
        window.removeEventListener(ev, goOnline);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [me, setPresenceStatus]);

  // Reflect total unread messages in the browser tab title
  const totalUnreadMessages = Object.values(unreadCounts).reduce(
    (sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0),
    0
  );

  useEffect(() => {
    if (me && totalUnreadMessages > 0) {
      document.title = `(${totalUnreadMessages}) ${BASE_DOCUMENT_TITLE}`;
    } else {
      document.title = BASE_DOCUMENT_TITLE;
    }
    return () => {
      document.title = BASE_DOCUMENT_TITLE;
    };
  }, [me, totalUnreadMessages]);

  // Guarded keyboard navigation: '/' focuses search, 'Esc' clears/blurs or closes active chat
  useEffect(() => {
    if (!me) return;

    const handleKeyDown = (e) => {
      if (e.isComposing || e.keyCode === 229) return;

      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      const isEditing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(activeEl?.isContentEditable);

      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isEditing
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (activeEl === searchInputRef.current) {
          if (searchQuery) {
            setSearchQuery('');
          } else {
            searchInputRef.current?.blur();
          }
          return;
        }
        if (isEditing) {
          activeEl?.blur?.();
          return;
        }
        if (activeChatId) {
          setActiveChat(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [me, activeChatId, searchQuery, setActiveChat]);

  // Support mobile/browser navbar Back button to return from an open chat
  useEffect(() => {
    const handlePopState = () => {
      if (useChatStore.getState().activeChatId) {
        pushedChatHistoryRef.current = false;
        useChatStore.getState().setActiveChat(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (me && activeChatId && !pushedChatHistoryRef.current) {
      window.history.pushState({ huddleChat: true }, '');
      pushedChatHistoryRef.current = true;
    } else if ((!me || !activeChatId) && pushedChatHistoryRef.current) {
      pushedChatHistoryRef.current = false;
      if (window.history.state?.huddleChat) {
        window.history.back();
      }
    }
  }, [me, activeChatId]);

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-[var(--color-surface)] text-[var(--color-text-primary)]">
      <Analytics />
      <ToastBanner />
      <IncomingCallBanner />
      <CallOverlay />
      {me && <ConnectionBanner />}

      {!me ? (
        <JoinScreen />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className={activeChatId ? 'hidden md:block' : 'block'}>
            <WorkspaceHeader
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchInputRef={searchInputRef}
            />
          </div>

          <div className="flex-1 min-h-0 p-0 md:px-5 md:pb-4 flex">
            <main
              style={{ boxShadow: 'var(--shadow-card)' }}
              className={`flex-1 min-h-0 flex md:rounded-2xl md:border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden ${
                activeChatId ? 'border-0' : 'border-t'
              }`}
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
