import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import {
  UnreadMessagesProvider,
  useUnreadMessages,
  UNREAD_POLL_INTERVAL_MS,
  formatUnreadBadgeCount,
} from './UnreadMessagesContext';
import MessageService from '../../services/MessageService';

vi.mock('../../services/MessageService', () => ({
  default: {
    getUnreadSummary: vi.fn(),
  },
}));

const setDocumentHidden = (hidden) => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
};

const Consumer = ({ onMount }) => {
  const ctx = useUnreadMessages();
  if (onMount) onMount(ctx);
  return (
    <div>
      <span data-testid="total-unread">{ctx.totalUnread}</span>
      <span data-testid="unread-convos">{ctx.unreadConversationsCount}</span>
      <span data-testid="latest-at">{ctx.latestMessageAt || ''}</span>
    </div>
  );
};

describe('UnreadMessagesContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setDocumentHidden(false);
    MessageService.getUnreadSummary.mockResolvedValue({
      data: {
        total_unread: 3,
        unread_conversations_count: 2,
        latest_message_at: '2026-12-30T10:42:00Z',
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    setDocumentHidden(false);
  });

  it('formats badge counts cleanly and caps above 99', () => {
    expect(formatUnreadBadgeCount(0)).toBeNull();
    expect(formatUnreadBadgeCount(-5)).toBeNull();
    expect(formatUnreadBadgeCount(3)).toBe('3');
    expect(formatUnreadBadgeCount(99)).toBe('99');
    expect(formatUnreadBadgeCount(120)).toBe('99+');
  });

  it('fetches unread summary on mount and polls every 30 seconds while visible', async () => {
    vi.useFakeTimers();

    render(
      <UnreadMessagesProvider>
        <Consumer />
      </UnreadMessagesProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('total-unread').textContent).toBe('3');
    expect(screen.getByTestId('unread-convos').textContent).toBe('2');

    MessageService.getUnreadSummary.mockResolvedValueOnce({
      data: {
        total_unread: 5,
        unread_conversations_count: 3,
        latest_message_at: '2026-12-30T10:45:00Z',
      },
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNREAD_POLL_INTERVAL_MS);
    });

    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('total-unread').textContent).toBe('5');
    expect(screen.getByTestId('unread-convos').textContent).toBe('3');
  });

  it('pauses polling when document.hidden is true and resumes with a single refresh when visible', async () => {
    vi.useFakeTimers();

    render(
      <UnreadMessagesProvider>
        <Consumer />
      </UnreadMessagesProvider>
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(1);

    // Hide the tab -> polling must pause
    setDocumentHidden(true);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNREAD_POLL_INTERVAL_MS * 3);
    });
    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(1);

    // Return to tab -> triggers one immediate refresh and resumes 30s interval
    MessageService.getUnreadSummary.mockResolvedValueOnce({
      data: {
        total_unread: 4,
        unread_conversations_count: 2,
        latest_message_at: '2026-12-30T11:00:00Z',
      },
    });

    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('total-unread').textContent).toBe('4');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNREAD_POLL_INTERVAL_MS);
    });
    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(3);
  });

  it('refreshes on window focus when visible', async () => {
    render(
      <UnreadMessagesProvider>
        <Consumer />
      </UnreadMessagesProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('total-unread').textContent).toBe('3');
    });

    MessageService.getUnreadSummary.mockResolvedValueOnce({
      data: {
        total_unread: 1,
        unread_conversations_count: 1,
        latest_message_at: '2026-12-30T11:05:00Z',
      },
    });

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId('total-unread').textContent).toBe('1');
    });
    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(2);
  });

  it('refreshUnreadSummary forces a fresh server request even while a poll is in-flight and ignores the stale response', async () => {
    let resolveStalePoll;
    let resolveFreshSummary;
    MessageService.getUnreadSummary
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveStalePoll = resolve;
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFreshSummary = resolve;
        })
      );

    let latestCtx = null;
    render(
      <UnreadMessagesProvider>
        <Consumer onMount={(ctx) => { latestCtx = ctx; }} />
      </UnreadMessagesProvider>
    );

    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(1);

    // Confirmed read triggers refreshUnreadSummary while initial poll is still in-flight
    act(() => {
      latestCtx.refreshUnreadSummary();
    });
    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(2);

    // Resolve fresh post-read summary first
    await act(async () => {
      resolveFreshSummary({
        data: {
          total_unread: 4,
          unread_conversations_count: 2,
          latest_message_at: '2026-12-30T10:30:00Z',
        },
      });
      await Promise.resolve();
    });

    expect(screen.getByTestId('total-unread').textContent).toBe('4');
    expect(screen.getByTestId('unread-convos').textContent).toBe('2');

    // Resolve older in-flight poll with stale pre-read data -> must not overwrite fresher server summary
    await act(async () => {
      resolveStalePoll({
        data: {
          total_unread: 9,
          unread_conversations_count: 4,
          latest_message_at: '2026-12-30T09:00:00Z',
        },
      });
      await Promise.resolve();
    });

    expect(screen.getByTestId('total-unread').textContent).toBe('4');
    expect(screen.getByTestId('unread-convos').textContent).toBe('2');
  });
});
