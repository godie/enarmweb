import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import MessageService from '../../services/MessageService';

export const UNREAD_POLL_INTERVAL_MS = 30000;

const DEFAULT_UNREAD_CONTEXT = {
  totalUnread: 0,
  unreadConversationsCount: 0,
  latestMessageAt: null,
  refreshUnreadSummary: () => Promise.resolve(),
};

const UnreadMessagesContext = createContext(DEFAULT_UNREAD_CONTEXT);

export const formatUnreadBadgeCount = (count) => {
  const numeric = Math.max(0, Number(count) || 0);
  if (numeric === 0) return null;
  return numeric > 99 ? '99+' : String(numeric);
};

export const UnreadMessagesProvider = ({ children }) => {
  const [summary, setSummary] = useState({
    totalUnread: 0,
    unreadConversationsCount: 0,
    latestMessageAt: null,
  });

  const isMountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const inFlightCountRef = useRef(0);
  const intervalRef = useRef(null);

  const fetchUnreadSummary = useCallback(async ({ force = false } = {}) => {
    if (!force && inFlightCountRef.current > 0) return;
    inFlightCountRef.current += 1;
    const seq = ++requestSeqRef.current;

    try {
      const res = await MessageService.getUnreadSummary();
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;

      const data = res?.data || {};
      const nextTotal = Math.max(0, Number(data.total_unread) || 0);
      const nextConversations = Math.max(0, Number(data.unread_conversations_count) || 0);
      const nextLatest = data.latest_message_at ?? null;

      setSummary((prev) => {
        if (
          prev.totalUnread === nextTotal
          && prev.unreadConversationsCount === nextConversations
          && prev.latestMessageAt === nextLatest
        ) {
          return prev;
        }
        return {
          totalUnread: nextTotal,
          unreadConversationsCount: nextConversations,
          latestMessageAt: nextLatest,
        };
      });
    } catch {
      // Keep previous unread counts on transient network/auth errors.
    } finally {
      inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
    }
  }, []);

  const refreshUnreadSummary = useCallback(
    () => fetchUnreadSummary({ force: true }),
    [fetchUnreadSummary]
  );

  useEffect(() => {
    isMountedRef.current = true;

    const clearPolling = () => {
      if (intervalRef.current != null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const startPolling = () => {
      clearPolling();
      intervalRef.current = setInterval(() => {
        if (!document.hidden) {
          fetchUnreadSummary();
        }
      }, UNREAD_POLL_INTERVAL_MS);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearPolling();
      } else {
        fetchUnreadSummary();
        startPolling();
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden) {
        fetchUnreadSummary();
        if (intervalRef.current == null) {
          startPolling();
        }
      }
    };

    if (!document.hidden) {
      fetchUnreadSummary();
      startPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      isMountedRef.current = false;
      clearPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [fetchUnreadSummary]);

  const value = useMemo(() => ({
    totalUnread: summary.totalUnread,
    unreadConversationsCount: summary.unreadConversationsCount,
    latestMessageAt: summary.latestMessageAt,
    refreshUnreadSummary,
  }), [summary, refreshUnreadSummary]);

  return (
    <UnreadMessagesContext.Provider value={value}>
      {children}
    </UnreadMessagesContext.Provider>
  );
};

export const useUnreadMessages = () => useContext(UnreadMessagesContext);

export default UnreadMessagesContext;
