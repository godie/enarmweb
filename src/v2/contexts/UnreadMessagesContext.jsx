import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import MessageService from '../../services/MessageService';

export const UNREAD_POLL_INTERVAL_MS = 30000;

const DEFAULT_UNREAD_CONTEXT = {
  totalUnread: 0,
  unreadConversationsCount: 0,
  latestMessageAt: null,
  refreshUnreadSummary: () => Promise.resolve(),
  syncUnreadCounts: () => {},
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
  const inFlightRef = useRef(false);
  const intervalRef = useRef(null);

  const fetchUnreadSummary = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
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
      inFlightRef.current = false;
    }
  }, []);

  const syncUnreadCounts = useCallback((conversations) => {
    if (!Array.isArray(conversations)) return;
    // Advance request sequence so any older in-flight poll cannot overwrite fresher local state.
    requestSeqRef.current += 1;

    let totalUnread = 0;
    let unreadConversationsCount = 0;
    for (const conv of conversations) {
      const count = Math.max(0, Number(conv?.unread_count) || 0);
      if (count > 0) {
        totalUnread += count;
        unreadConversationsCount += 1;
      }
    }

    setSummary((prev) => {
      if (
        prev.totalUnread === totalUnread
        && prev.unreadConversationsCount === unreadConversationsCount
      ) {
        return prev;
      }
      return {
        ...prev,
        totalUnread,
        unreadConversationsCount,
      };
    });
  }, []);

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
    refreshUnreadSummary: fetchUnreadSummary,
    syncUnreadCounts,
  }), [summary, fetchUnreadSummary, syncUnreadCounts]);

  return (
    <UnreadMessagesContext.Provider value={value}>
      {children}
    </UnreadMessagesContext.Provider>
  );
};

export const useUnreadMessages = () => useContext(UnreadMessagesContext);

export default UnreadMessagesContext;
