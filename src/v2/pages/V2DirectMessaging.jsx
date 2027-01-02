import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, Fragment } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import MessageService from '../../services/MessageService';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import V2OverlayShell from '../components/V2OverlayShell';
import { useUnreadMessages } from '../contexts/UnreadMessagesContext';
import { getRateLimitMessage } from '../utils/errorMessages';
import '../styles/v2-theme.css';

// Polling interval for new messages in the active conversation (5 seconds)
const POLL_INTERVAL = 5000;
// Polling interval for refreshing the conversation sidebar (15 seconds)
const SIDEBAR_POLL_INTERVAL = 15000;
// Default page size of GET /messages/:user_id in the paginated API.
const MESSAGE_PAGE_SIZE = 50;
// Consecutive failed polls before surfacing the non-blocking sync warning banner.
const SYNC_WARNING_THRESHOLD = 2;
// Distance from bottom (in px) considered "near bottom" for auto-scrolling.
const NEAR_BOTTOM_THRESHOLD = 100;

const HONORIFIC_PREFIXES = new Set(['dr', 'dr.', 'dra', 'dra.', 'lic', 'lic.', 'med', 'med.']);

const isValidHttpUrl = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const getInitials = (displayName) => {
  if (typeof displayName !== 'string') return '';
  const words = displayName
    .trim()
    .split(/\s+/)
    .filter((word) => word && !HONORIFIC_PREFIXES.has(word.toLowerCase()));
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

const getTimestampMs = (dateString) => {
  if (!dateString) return -Infinity;
  const ms = new Date(dateString).getTime();
  return Number.isNaN(ms) ? -Infinity : ms;
};

const sortConversationsByRecency = (list, prioritizedId = null) => {
  return [...list].sort((a, b) => {
    const timeDiff = getTimestampMs(b.last_message_time) - getTimestampMs(a.last_message_time);
    if (timeDiff !== 0) return timeDiff;
    if (prioritizedId != null) {
      if (a.id === prioritizedId && b.id !== prioritizedId) return -1;
      if (b.id === prioritizedId && a.id !== prioritizedId) return 1;
    }
    return 0;
  });
};

const isDraftConversation = (conversation) => (
  String(conversation?.id ?? '').startsWith('new-')
);

const mergeRefreshedConversations = (prevConversations, serverConversations) => {
  const prevByParticipantId = new Map(
    prevConversations.map((conv) => [String(conv.participant.id), conv])
  );
  const serverParticipantIds = new Set(
    serverConversations.map((conv) => String(conv.participant.id))
  );

  const mergedServer = serverConversations.map((serverConv) => {
    const participantKey = String(serverConv.participant.id);
    const prevConv = prevByParticipantId.get(participantKey);

    let lastMessage = serverConv.last_message;
    let lastMessageTime = serverConv.last_message_time;

    if (
      prevConv
      && getTimestampMs(prevConv.last_message_time) > getTimestampMs(serverConv.last_message_time)
    ) {
      lastMessage = prevConv.last_message;
      lastMessageTime = prevConv.last_message_time;
    }

    return {
      ...serverConv,
      last_message: lastMessage,
      last_message_time: lastMessageTime,
      unread_count: serverConv.unread_count,
    };
  });

  const unsentDrafts = prevConversations.filter(
    (conv) => isDraftConversation(conv) && !serverParticipantIds.has(String(conv.participant.id))
  );

  return [...unsentDrafts, ...sortConversationsByRecency(mergedServer)];
};

// GET /messages devuelve contactos con last_message, last_message_time, unread_count y metadata.
const normalizeContact = (contact) => ({
  id: contact.id,
  participant: {
    id: contact.id,
    name: contact.name || contact.username || 'Usuario',
    username: contact.username || '',
    specialty: contact.specialty || '',
    avatar: contact.avatar || '',
  },
  last_message: contact.last_message || '',
  last_message_time: contact.last_message_time || null,
  unread_count: Number(contact.unread_count) || 0,
});

// GET /messages/:user_id devuelve {id, content, sender_id, created_at}.
const normalizeMessage = (message) => ({
  id: message.id,
  text: message.content ?? message.text ?? '',
  sender_id: message.sender_id,
  time: message.created_at ?? message.time,
  status: 'sent',
});

const normalizeMessages = (data) => (Array.isArray(data) ? data : []).map(normalizeMessage);

const formatParticipantMeta = (participant) => {
  if (!participant) return '';
  const parts = [];
  if (participant.username) parts.push(`@${participant.username}`);
  if (participant.specialty) parts.push(participant.specialty);
  return parts.join(' · ');
};

// Reconcile server messages by ID while preserving local pending/failed optimistic entries
// and, when older pages were loaded, preserving previously prepended history.
const mergePolledMessages = (prevMessages, serverMessages, preserveOlder = false) => {
  const serverIds = new Set(serverMessages.map((msg) => String(msg.id)));
  const olderLoaded = preserveOlder
    ? prevMessages.filter(
        (msg) => msg.status !== 'sending' && msg.status !== 'failed' && !serverIds.has(String(msg.id))
      )
    : [];
  const localPendingOrFailed = prevMessages.filter(
    (msg) => (msg.status === 'sending' || msg.status === 'failed') && !serverIds.has(String(msg.id))
  );
  const merged = [...olderLoaded, ...serverMessages, ...localPendingOrFailed];

  if (
    merged.length === prevMessages.length &&
    merged.every(
      (msg, index) =>
        String(msg.id) === String(prevMessages[index]?.id) &&
        msg.text === prevMessages[index]?.text &&
        msg.status === prevMessages[index]?.status &&
        msg.time === prevMessages[index]?.time
    )
  ) {
    return prevMessages;
  }

  return merged;
};

// Prepend older server messages without duplicating already-loaded IDs.
const prependOlderMessages = (prevMessages, olderMessages) => {
  const existingIds = new Set(prevMessages.map((msg) => String(msg.id)));
  const uniqueOlder = olderMessages.filter((msg) => !existingIds.has(String(msg.id)));
  if (uniqueOlder.length === 0) return prevMessages;
  return [...uniqueOlder, ...prevMessages];
};

// Replace a temporary optimistic entry with the saved server record without duplicating.
const replaceOptimisticMessage = (prevMessages, tempId, savedMessage) => {
  const savedIdStr = String(savedMessage.id);
  const alreadyPresent = prevMessages.some(
    (msg) => msg.id !== tempId && String(msg.id) === savedIdStr
  );
  if (alreadyPresent) {
    return prevMessages
      .filter((msg) => msg.id !== tempId)
      .map((msg) => (String(msg.id) === savedIdStr ? savedMessage : msg));
  }
  return prevMessages.map((msg) => (msg.id === tempId ? savedMessage : msg));
};

const NEWEST_PAGE_PARAMS = { page: 1, per_page: MESSAGE_PAGE_SIZE };

// Format time for message display
const formatMessageTime = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

// Calendar date key (local YYYY-MM-DD) for grouping messages by day
const getDateKey = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return '';
  }
};

// Format calendar date divider label ('Hoy', 'Ayer', or Spanish formatted date)
const formatDateDivider = (dateString, now = new Date()) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((startOfToday - startOfDate) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Hoy';
    if (diffDays === 1) return 'Ayer';

    const options = { day: 'numeric', month: 'long' };
    if (date.getFullYear() !== now.getFullYear()) {
      options.year = 'numeric';
    }
    return date.toLocaleDateString('es-MX', options);
  } catch {
    return '';
  }
};

// Format relative time for conversation list
const formatRelativeTime = (dateString) => {
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    const now = new Date();
    const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((startOfToday - startOfDate) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return formatMessageTime(dateString);
    if (diffDays === 1) return 'Ayer';
    if (diffDays > 1 && diffDays < 7) return `Hace ${diffDays} días`;
    return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
};

// Loading skeleton for conversations
const ConversationsSkeleton = () => (
  <div className='v2-messaging-skeleton'>
    {[1, 2, 3, 4].map(i => (
      <div key={i} className='v2-messaging-skeleton-item'>
        <div className='skeleton-circle' style={{ width: '48px', height: '48px' }}></div>
        <div className='v2-flex-1'>
          <div className='skeleton-bar' style={{ width: '60%', height: '16px', marginBottom: '8px' }}></div>
          <div className='skeleton-bar' style={{ width: '80%', height: '12px' }}></div>
        </div>
      </div>
    ))}
  </div>
);

// Loading skeleton for messages
const MessagesSkeleton = () => (
  <div className='v2-messaging-skeleton'>
    {[1, 2, 3].map(i => (
      <div key={i} style={{ display: 'flex', flexDirection: i % 2 === 0 ? 'row-reverse' : 'row', gap: '8px', marginBottom: '16px' }}>
        <div className='skeleton-bar' style={{ width: '200px', height: '48px', borderRadius: '20px' }}></div>
      </div>
    ))}
  </div>
);

// Error state component
const ErrorState = ({ message, onRetry }) => (
  <div className='v2-error-state'>
    <i className='material-icons v2-error-icon v2-mb-12'>
      cloud_off
    </i>
    <p className='v2-body-large v2-text-error v2-m-0 v2-mb-8'>
      {message || 'Error al cargar los mensajes'}
    </p>
    <button type='button' className='v2-btn-tonal' onClick={onRetry}>
      <i className='material-icons'>refresh</i>
      Reintentar
    </button>
  </div>
);

// Empty state for no conversations
const EmptyConversations = () => (
  <div className='v2-empty-state'>
    <i className='material-icons v2-outline-icon-lg v2-mb-12'>
      forum
    </i>
    <p className='v2-body-large v2-text-secondary v2-m-0'>
      No tienes conversaciones aún
    </p>
    <p className='v2-label-large v2-text-outline v2-mt-4 v2-mb-0'>
      Busca un usuario para iniciar un chat
    </p>
  </div>
);

// Shared participant avatar with validated HTTP(S) image and initials/icon fallback
const ParticipantAvatar = ({ participant, size = 'md', className = '' }) => {
  const [failedUrl, setFailedUrl] = useState(null);
  const avatarUrl = typeof participant?.avatar === 'string' ? participant.avatar.trim() : '';
  const showImage = isValidHttpUrl(avatarUrl) && failedUrl !== avatarUrl;
  const displayName = participant?.name || participant?.username || 'Usuario';
  const initials = getInitials(displayName);
  const sizeClass = size === 'sm' ? 'v2-messaging-avatar-sm' : size === 'lg' ? 'v2-messaging-avatar-lg' : '';
  const classes = ['v2-messaging-avatar', sizeClass, className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      {showImage ? (
        <img
          src={avatarUrl}
          alt={displayName}
          className='v2-messaging-avatar-img'
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : initials ? (
        <span className='v2-messaging-avatar-initials' aria-hidden='true'>
          {initials}
        </span>
      ) : (
        <i className='material-icons' aria-hidden='true'>person</i>
      )}
    </div>
  );
};

// Conversation list item
const ConversationItem = ({ conversation, isSelected, onSelect }) => {
  const participant = conversation.participant;
  const isUnread = conversation.unread_count > 0;

  return (
    <button
      type='button'
      className={`v2-messaging-conversation-item ${isSelected ? 'selected' : ''} ${isUnread ? 'unread' : ''}`}
      onClick={() => onSelect(conversation)}
      aria-label={`Conversación con ${participant.name}`}
    >
      <ParticipantAvatar participant={participant} />
      <div className='v2-messaging-conversation-content'>
        <div className='v2-messaging-conversation-header'>
          <span className='v2-messaging-conversation-name'>{participant.name}</span>
          <span className='v2-messaging-conversation-time'>
            {formatRelativeTime(conversation.last_message_time)}
          </span>
        </div>
        <div className='v2-messaging-conversation-preview'>
          <p className='v2-messaging-conversation-last-message'>
            {conversation.last_message || (participant.username ? `@${participant.username}` : '')}
          </p>
          {isUnread && (
            <span className='v2-messaging-unread-badge'>{conversation.unread_count}</span>
          )}
        </div>
      </div>
    </button>
  );
};

// Single message bubble
const MessageBubble = ({ message, isOwnMessage, onRetry, onDismiss }) => {
  const isFailed = message.status === 'failed';
  const isSending = message.status === 'sending';
  const bubbleClasses = [
    'v2-messaging-bubble',
    isOwnMessage ? 'own' : 'other',
    isSending ? 'sending' : '',
    isFailed ? 'failed' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={`v2-messaging-bubble-container ${isOwnMessage ? 'own' : 'other'} ${isFailed ? 'failed' : ''}`}>
      <div className={bubbleClasses}>
        <p className='v2-body-large v2-m-0'>{message.text}</p>
        {isFailed && (
          <i className='material-icons v2-messaging-bubble-error-icon' aria-hidden='true'>
            error_outline
          </i>
        )}
      </div>
      {isFailed ? (
        <div className='v2-messaging-bubble-status' role='alert'>
          <span className='v2-messaging-bubble-error-label'>
            <i className='material-icons' aria-hidden='true'>error_outline</i>
            <span className='v2-messaging-bubble-error-copy'>
              <span className='v2-messaging-bubble-error-title'>No se pudo enviar</span>
              {message.errorText && message.errorText !== 'No se pudo enviar' && (
                <span className='v2-messaging-bubble-error-detail'>{message.errorText}</span>
              )}
            </span>
          </span>
          <button
            type='button'
            className='v2-messaging-bubble-action-btn retry'
            onClick={() => onRetry(message)}
          >
            Reintentar
          </button>
          <button
            type='button'
            className='v2-messaging-bubble-action-btn dismiss'
            onClick={() => onDismiss(message.id)}
          >
            Descartar
          </button>
        </div>
      ) : (
        <span className='v2-messaging-bubble-time'>
          {isSending ? 'Enviando...' : formatMessageTime(message.time)}
        </span>
      )}
    </div>
  );
};

// Search panel for finding users
const UserSearchPanel = ({ onClose, onSelectUser, returnFocusRef, shouldRestoreFocus }) => {
  const searchInputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  // Debounced search against GET /v2/users/search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      setSearching(false);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await UserService.searchUsers(trimmed);
        if (cancelled) return;
        setResults(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (cancelled) return;
        console.error('Error searching users:', { status: err?.response?.status ?? 'network_error' });
        setResults([]);
        setSearchError('No se pudieron buscar usuarios. Intenta de nuevo.');
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, retryCount]);

  return (
    <V2OverlayShell
      isOpen
      onClose={onClose}
      mode='inline'
      ariaLabelledBy='v2-messaging-search-title'
      className='v2-messaging-search-panel'
      initialFocusRef={searchInputRef}
      returnFocusRef={returnFocusRef}
      shouldRestoreFocus={shouldRestoreFocus}
    >
      <div className='v2-messaging-search-header'>
        <h3 id='v2-messaging-search-title' className='v2-title-large v2-m-0'>Nueva conversación</h3>
        <button type='button' className='v2-btn-icon' onClick={onClose} aria-label='Cerrar búsqueda'>
          <i className='material-icons'>close</i>
        </button>
      </div>
      <div className='v2-input-outlined v2-mt-16'>
        <label htmlFor='msg-search'>Buscar usuario</label>
        <input
          ref={searchInputRef}
          id='msg-search'
          type='text'
          placeholder='Nombre o usuario...'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {searching && (
        <div className='v2-flex-justify-center v2-p-16' role='status' aria-label='Buscando usuarios'>
          <i className='material-icons v2-rotate-animation'>refresh</i>
        </div>
      )}
      {!searching && searchError && (
        <div className='v2-messaging-search-error' role='alert'>
          <i className='material-icons v2-text-error'>cloud_off</i>
          <p className='v2-body-medium v2-text-error v2-m-0'>{searchError}</p>
          <button
            type='button'
            className='v2-btn-tonal'
            onClick={() => setRetryCount((count) => count + 1)}
          >
            <i className='material-icons'>refresh</i>
            Reintentar
          </button>
        </div>
      )}
      {!searching && !searchError && query.trim().length >= 2 && results.length === 0 && (
        <p className='v2-label-large v2-text-center v2-text-outline v2-p-16'>
          No se encontraron usuarios
        </p>
      )}
      <div className='v2-messaging-search-results' role='list'>
        {results.map((user) => {
          const meta = formatParticipantMeta(user);
          return (
            <button
              key={user.id}
              type='button'
              className='v2-messaging-search-result-item'
              onClick={() => onSelectUser(user)}
            >
              <ParticipantAvatar participant={user} size='sm' />
              <div className='v2-messaging-search-result-info'>
                <span className='v2-messaging-search-result-name'>
                  {user.name || user.username || 'Usuario'}
                </span>
                {meta && (
                  <span className='v2-messaging-search-result-meta'>{meta}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </V2OverlayShell>
  );
};

// Main component
const V2DirectMessaging = () => {
  const history = useHistory();
  const location = useLocation();
  const { refreshUnreadSummary } = useUnreadMessages();
  const messagesAreaRef = useRef(null);
  const messagesEndRef = useRef(null);
  const pollRef = useRef(null);
  const sidebarPollRef = useRef(null);
  const sidebarInFlightCountRef = useRef(0);
  const sidebarRequestSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const conversationsRef = useRef([]);
  const inputRef = useRef(null);
  const newChatButtonRef = useRef(null);
  const selectingUserRef = useRef(false);
  const consecutivePollFailuresRef = useRef(0);
  const selectedParticipantIdRef = useRef(null);
  const messagesRequestIdRef = useRef(0);
  const handledQueryUserIdRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const shouldForceScrollRef = useRef(false);
  const pendingScrollRestoreRef = useRef(null);
  const messagesRef = useRef([]);
  const currentPageRef = useRef(1);

  // State
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [error, setError] = useState(null);
  const [messagesError, setMessagesError] = useState(null);
  const [olderMessagesError, setOlderMessagesError] = useState(null);
  const [syncWarning, setSyncWarning] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const [loadingTargetProfile, setLoadingTargetProfile] = useState(false);
  const [targetProfileError, setTargetProfileError] = useState(null);
  const [targetProfileRetryCount, setTargetProfileRetryCount] = useState(0);

  // Get current user info
  const currentUser = useMemo(() => {
    try {
      return Auth.getUserInfo() || { id: 'me', name: 'Tú' };
    } catch {
      return { id: 'me', name: 'Tú' };
    }
  }, []);

  useEffect(() => {
    selectedParticipantIdRef.current = selectedConversation?.participant?.id ?? null;
  }, [selectedConversation]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      messagesRequestIdRef.current += 1;
      sidebarRequestSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  // Scroll to bottom of messages (safe for test environments without scrollIntoView)
  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
      try {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
      } catch {
        // Ignore scroll errors in test environments
      }
    }
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const el = messagesAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasNewMessages(false);
    }
  }, []);

  useLayoutEffect(() => {
    if (pendingScrollRestoreRef.current) {
      const el = messagesAreaRef.current;
      if (el) {
        const { prevScrollHeight, prevScrollTop } = pendingScrollRestoreRef.current;
        const delta = el.scrollHeight - prevScrollHeight;
        el.scrollTop = prevScrollTop + Math.max(0, delta);
      }
      pendingScrollRestoreRef.current = null;
      return;
    }

    if (messages.length > 0 && (shouldForceScrollRef.current || isNearBottomRef.current)) {
      scrollToBottom();
      shouldForceScrollRef.current = false;
      setHasNewMessages(false);
    }
  }, [messages, scrollToBottom]);

  // Fetch conversations (initial load & explicit retry)
  const fetchConversations = useCallback(async () => {
    sidebarInFlightCountRef.current += 1;
    const requestSeq = ++sidebarRequestSeqRef.current;
    try {
      const res = await MessageService.getConversations();
      if (!isMountedRef.current || requestSeq !== sidebarRequestSeqRef.current) return;
      const data = Array.isArray(res.data) ? res.data : [];
      const normalized = data.map(normalizeContact);
      const merged = mergeRefreshedConversations(
        conversationsRef.current,
        normalized
      );
      conversationsRef.current = merged;
      setConversations(merged);
      setError(null);
    } catch (err) {
      if (!isMountedRef.current || requestSeq !== sidebarRequestSeqRef.current) return;
      console.error('Error fetching conversations:', { status: err?.response?.status ?? 'network_error' });
      conversationsRef.current = [];
      setConversations([]);
      setError('No se pudieron cargar las conversaciones.');
    } finally {
      sidebarInFlightCountRef.current = Math.max(0, sidebarInFlightCountRef.current - 1);
      if (isMountedRef.current && requestSeq === sidebarRequestSeqRef.current) {
        setLoadingConversations(false);
      }
    }
  }, []);

  // Background refresh for the conversation sidebar (preserves drafts and existing messages on error)
  const refreshConversations = useCallback(async ({ force = false } = {}) => {
    if (!force && sidebarInFlightCountRef.current > 0) return;
    sidebarInFlightCountRef.current += 1;
    const requestSeq = ++sidebarRequestSeqRef.current;
    try {
      const res = await MessageService.getConversations();
      if (!isMountedRef.current || requestSeq !== sidebarRequestSeqRef.current) return;
      const data = Array.isArray(res.data) ? res.data : [];
      const normalized = data.map(normalizeContact);
      const merged = mergeRefreshedConversations(
        conversationsRef.current,
        normalized
      );
      conversationsRef.current = merged;
      setConversations(merged);
      setError(null);
    } catch (err) {
      if (!isMountedRef.current || requestSeq !== sidebarRequestSeqRef.current) return;
      console.error('Error refreshing conversations:', { status: err?.response?.status ?? 'network_error' });
    } finally {
      sidebarInFlightCountRef.current = Math.max(0, sidebarInFlightCountRef.current - 1);
      if (isMountedRef.current && requestSeq === sidebarRequestSeqRef.current) {
        setLoadingConversations(false);
      }
    }
  }, []);

  // Fetch messages for a conversation
  const fetchMessages = useCallback(async (conversation) => {
    if (!conversation) return;
    const requestId = ++messagesRequestIdRef.current;
    setLoadingMessages(true);
    setMessagesError(null);
    setOlderMessagesError(null);
    setCurrentPage(1);
    currentPageRef.current = 1;
    setHasOlderMessages(false);
    setLoadingOlderMessages(false);
    setHasNewMessages(false);
    shouldForceScrollRef.current = true;
    isNearBottomRef.current = true;
    pendingScrollRestoreRef.current = null;

    try {
      const res = await MessageService.getConversation(conversation.participant.id, NEWEST_PAGE_PARAMS);
      if (requestId !== messagesRequestIdRef.current) return;
      const normalized = normalizeMessages(res.data);
      setMessages(normalized);
      setHasOlderMessages(normalized.length >= MESSAGE_PAGE_SIZE);
      setMessagesError(null);
      consecutivePollFailuresRef.current = 0;
      setSyncWarning(false);
      // Refresh sidebar counts and server unread summary from the server after confirmed read
      refreshConversations({ force: true });
      refreshUnreadSummary();
    } catch (err) {
      if (requestId !== messagesRequestIdRef.current) return;
      console.error('Error fetching messages:', { status: err?.response?.status ?? 'network_error' });
      setMessages([]);
      setHasOlderMessages(false);
      setMessagesError('No se pudieron cargar los mensajes.');
    } finally {
      if (requestId === messagesRequestIdRef.current) {
        setLoadingMessages(false);
      }
    }
  }, [refreshConversations, refreshUnreadSummary]);

  // Load older page of messages and preserve scroll position
  const handleLoadOlderMessages = useCallback(async () => {
    if (!selectedConversation || loadingOlderMessages || !hasOlderMessages) return;
    const requestId = messagesRequestIdRef.current;
    const participantId = selectedConversation.participant.id;
    const nextPage = currentPage + 1;

    setLoadingOlderMessages(true);
    setOlderMessagesError(null);
    try {
      const res = await MessageService.getConversation(participantId, {
        page: nextPage,
        per_page: MESSAGE_PAGE_SIZE,
      });
      if (requestId !== messagesRequestIdRef.current) return;
      const olderMessages = normalizeMessages(res.data);
      const el = messagesAreaRef.current;
      if (el) {
        pendingScrollRestoreRef.current = {
          prevScrollHeight: el.scrollHeight,
          prevScrollTop: el.scrollTop,
        };
      }
      setMessages((prev) => prependOlderMessages(prev, olderMessages));
      setCurrentPage(nextPage);
      currentPageRef.current = nextPage;
      setOlderMessagesError(null);
      if (olderMessages.length < MESSAGE_PAGE_SIZE) {
        setHasOlderMessages(false);
      }
      if (olderMessages.length > 0) {
        refreshConversations({ force: true });
        refreshUnreadSummary();
      }
    } catch (err) {
      if (requestId !== messagesRequestIdRef.current) return;
      console.error('Error loading older messages:', { status: err?.response?.status ?? 'network_error' });
      setOlderMessagesError('No se pudieron cargar los mensajes anteriores');
    } finally {
      if (requestId === messagesRequestIdRef.current) {
        setLoadingOlderMessages(false);
      }
    }
  }, [selectedConversation, loadingOlderMessages, hasOlderMessages, currentPage, refreshConversations, refreshUnreadSummary]);

  const handleJumpToLatest = useCallback(() => {
    shouldForceScrollRef.current = false;
    isNearBottomRef.current = true;
    setHasNewMessages(false);
    scrollToBottom();
  }, [scrollToBottom]);

  // Poll for new messages in the selected conversation using ID-based reconciliation.
  useEffect(() => {
    if (!selectedConversation) return undefined;
    let cancelled = false;
    let inFlight = false;
    let activeController = null;
    let latestPollSeq = 0;
    let lastAppliedPollSeq = 0;
    consecutivePollFailuresRef.current = 0;
    setSyncWarning(false);

    const participantId = selectedConversation.participant.id;

    const clearScheduledPoll = () => {
      if (pollRef.current !== null) {
        clearTimeout(pollRef.current);
        pollRef.current = null;
      }
    };

    const abortActivePoll = () => {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      inFlight = false;
    };

    const isAbortError = (err, signal) =>
      Boolean(signal?.aborted) ||
      err?.code === 'ERR_CANCELED' ||
      err?.name === 'AbortError' ||
      err?.name === 'CanceledError';

    const scheduleNextPoll = () => {
      clearScheduledPoll();
      if (cancelled || document.hidden) return;
      pollRef.current = setTimeout(poll, POLL_INTERVAL);
    };

    const poll = async () => {
      if (cancelled || document.hidden || inFlight) return;
      clearScheduledPoll();
      inFlight = true;
      const controller = new AbortController();
      activeController = controller;
      const pollSeq = ++latestPollSeq;
      const requestId = messagesRequestIdRef.current;

      try {
        const res = await MessageService.getConversation(
          participantId,
          NEWEST_PAGE_PARAMS,
          { signal: controller.signal }
        );
        const data = normalizeMessages(res.data);
        if (
          cancelled ||
          controller.signal.aborted ||
          pollSeq <= lastAppliedPollSeq ||
          requestId !== messagesRequestIdRef.current
        ) {
          return;
        }
        lastAppliedPollSeq = pollSeq;
        consecutivePollFailuresRef.current = 0;
        setSyncWarning(false);
        const knownIds = new Set(messagesRef.current.map((msg) => String(msg.id)));
        const hasIncomingNew = data.some((msg) => !knownIds.has(String(msg.id)));
        const hasLoadedOlderPages = currentPageRef.current > 1;
        setMessages((prev) => mergePolledMessages(prev, data, hasLoadedOlderPages));
        if (!hasLoadedOlderPages) {
          setHasOlderMessages(data.length >= MESSAGE_PAGE_SIZE);
        }
        if (hasIncomingNew) {
          refreshConversations({ force: true });
          refreshUnreadSummary();
          if (!isNearBottomRef.current) {
            setHasNewMessages(true);
          }
        }
      } catch (err) {
        if (
          cancelled ||
          isAbortError(err, controller.signal) ||
          pollSeq <= lastAppliedPollSeq ||
          requestId !== messagesRequestIdRef.current
        ) {
          return;
        }
        console.error('Error polling messages:', { status: err?.response?.status ?? 'network_error' });
        consecutivePollFailuresRef.current += 1;
        if (consecutivePollFailuresRef.current >= SYNC_WARNING_THRESHOLD) {
          setSyncWarning(true);
        }
      } finally {
        if (activeController === controller) {
          activeController = null;
          inFlight = false;
          scheduleNextPoll();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (cancelled) return;
      if (document.hidden) {
        clearScheduledPoll();
        abortActivePoll();
      } else {
        poll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden) {
      scheduleNextPoll();
    }

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearScheduledPoll();
      abortActivePoll();
    };
  }, [selectedConversation, refreshConversations, refreshUnreadSummary]);

  // Initial load
  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Refresh conversation sidebar every 15 seconds while visible and on window focus
  useEffect(() => {
    const clearSidebarPolling = () => {
      if (sidebarPollRef.current != null) {
        clearInterval(sidebarPollRef.current);
        sidebarPollRef.current = null;
      }
    };

    const startSidebarPolling = () => {
      clearSidebarPolling();
      sidebarPollRef.current = setInterval(() => {
        if (!document.hidden) {
          refreshConversations();
        }
      }, SIDEBAR_POLL_INTERVAL);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearSidebarPolling();
      } else {
        refreshConversations();
        startSidebarPolling();
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden) {
        refreshConversations();
        if (sidebarPollRef.current == null) {
          startSidebarPolling();
        }
      }
    };

    if (!document.hidden) {
      startSidebarPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      clearSidebarPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [refreshConversations]);

  // Handle conversation selection
  const handleSelectConversation = useCallback((conversation) => {
    setTargetProfileError(null);
    setLoadingTargetProfile(false);
    setSelectedConversation(conversation);
    setShowMobileChat(true);
    setSyncWarning(false);
    setOlderMessagesError(null);
    fetchMessages(conversation);
  }, [fetchMessages]);

  // Shared delivery helper for initial send and failed-message retry
  const deliverMessage = useCallback(async ({ tempId, text, conversationId, participantId }) => {
    try {
      const res = await MessageService.sendMessage({
        receiver_id: participantId,
        content: text
      });

      const savedRecord = res?.data && res.data.id != null
        ? normalizeMessage(res.data)
        : {
            id: tempId,
            text,
            sender_id: currentUser.id ?? 'me',
            time: new Date().toISOString(),
            status: 'sent',
          };

      if (String(selectedParticipantIdRef.current) === String(participantId)) {
        setMessages((prev) => replaceOptimisticMessage(prev, tempId, savedRecord));
      }

      // Update conversation list with new last message and move it to the top by recency
      setConversations((prev) => {
        const updated = prev.map((c) => (
          c.id === conversationId || String(c.participant.id) === String(participantId)
            ? {
                ...c,
                last_message: savedRecord.text,
                last_message_time: savedRecord.time,
              }
            : c
        ));
        return sortConversationsByRecency(updated, conversationId);
      });
    } catch (err) {
      console.error('Error sending message:', { status: err?.response?.status ?? 'network_error' });
      const failureLabel = getRateLimitMessage(err) || 'No se pudo enviar';
      if (String(selectedParticipantIdRef.current) === String(participantId)) {
        setMessages((prev) =>
          prev.map((msg) => (
            msg.id === tempId
              ? { ...msg, status: 'failed', errorText: failureLabel }
              : msg
          ))
        );
      }
    }
  }, [currentUser.id]);

  // Handle sending a message
  const handleSendMessage = useCallback(async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedConversation) return;

    const messageText = newMessage.trim();
    const conversationId = selectedConversation.id;
    const participantId = selectedConversation.participant.id;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    setNewMessage('');
    setSendingMessage(true);
    shouldForceScrollRef.current = true;
    isNearBottomRef.current = true;
    setHasNewMessages(false);

    // Optimistic update in sending state
    const optimisticMessage = {
      id: tempId,
      text: messageText,
      sender_id: currentUser.id ?? 'me',
      time: new Date().toISOString(),
      status: 'sending',
    };
    setMessages((prev) => [...prev, optimisticMessage]);

    try {
      await deliverMessage({ tempId, text: messageText, conversationId, participantId });
    } finally {
      setSendingMessage(false);
    }
  }, [newMessage, selectedConversation, currentUser.id, deliverMessage]);

  // Handle retrying a failed message
  const handleRetryMessage = useCallback(async (failedMessage) => {
    if (!selectedConversation || !failedMessage) return;

    const conversationId = selectedConversation.id;
    const participantId = selectedConversation.participant.id;

    setMessages((prev) =>
      prev.map((msg) => (
        msg.id === failedMessage.id
          ? { ...msg, status: 'sending', errorText: null }
          : msg
      ))
    );

    await deliverMessage({
      tempId: failedMessage.id,
      text: failedMessage.text,
      conversationId,
      participantId,
    });
  }, [selectedConversation, deliverMessage]);

  // Handle dismissing a failed message
  const handleDismissMessage = useCallback((failedMessageId) => {
    setMessages((prev) => prev.filter((msg) => msg.id !== failedMessageId));
  }, []);

  // Handle starting a new conversation from search
  const handleStartConversation = useCallback((user) => {
    setTargetProfileError(null);
    setLoadingTargetProfile(false);
    const existingConv = conversations.find((c) => String(c.participant.id) === String(user.id));
    if (existingConv) {
      const alreadySelected = String(selectedParticipantIdRef.current) === String(existingConv.participant.id);
      handleSelectConversation(existingConv);
      if (alreadySelected) {
        inputRef.current?.focus();
      }
    } else {
      messagesRequestIdRef.current += 1;
      setLoadingMessages(false);
      setMessagesError(null);
      setOlderMessagesError(null);
      setCurrentPage(1);
      currentPageRef.current = 1;
      setHasOlderMessages(false);
      setLoadingOlderMessages(false);
      setHasNewMessages(false);
      isNearBottomRef.current = true;
      const newConv = {
        id: `new-${user.id}`,
        participant: {
          id: user.id,
          name: user.name || user.username || 'Usuario',
          username: user.username || '',
          specialty: user.specialty || '',
          avatar: user.avatar || '',
        },
        last_message: '',
        last_message_time: null,
        unread_count: 0
      };
      setConversations((prev) => (
        prev.some((c) => String(c.participant.id) === String(user.id)) ? prev : [newConv, ...prev]
      ));
      setSelectedConversation(newConv);
      setMessages([]);
      setSyncWarning(false);
      setShowMobileChat(true);
    }
    setShowSearch(false);
  }, [conversations, handleSelectConversation]);

  const handleOpenSearch = useCallback(() => {
    selectingUserRef.current = false;
    setShowSearch(true);
  }, []);

  const handleSelectUserFromSearch = useCallback((user) => {
    selectingUserRef.current = true;
    handleStartConversation(user);
    inputRef.current?.focus();
  }, [handleStartConversation]);

  const handleRetryTargetProfile = useCallback(() => {
    setTargetProfileRetryCount((count) => count + 1);
  }, []);

  const handleSearchFromProfileError = useCallback(() => {
    setShowMobileChat(false);
    handleOpenSearch();
  }, [handleOpenSearch]);

  // Pre-select existing thread or open draft conversation from ?userId= query parameter
  const queryTargetUserId = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const raw = params.get('userId');
    return raw ? raw.trim() : null;
  }, [location.search]);

  useEffect(() => {
    if (!queryTargetUserId || loadingConversations) return undefined;
    if (String(queryTargetUserId) === String(currentUser.id)) return undefined;
    const requestKey = `${queryTargetUserId}:${targetProfileRetryCount}`;
    if (handledQueryUserIdRef.current === requestKey) return undefined;

    handledQueryUserIdRef.current = requestKey;
    let cancelled = false;

    const openTargetThread = async () => {
      const existingConv = conversations.find(
        (c) => String(c.participant.id) === String(queryTargetUserId)
      );
      if (existingConv) {
        if (!cancelled) {
          setTargetProfileError(null);
          setLoadingTargetProfile(false);
          handleSelectConversation(existingConv);
        }
        return;
      }

      setLoadingTargetProfile(true);
      setTargetProfileError(null);
      setShowMobileChat(true);

      try {
        const res = await UserService.getPublicProfile(queryTargetUserId);
        if (cancelled) return;
        if (!res?.data) {
          throw new Error('Perfil no disponible');
        }
        const profile = res.data;
        const resolvedId = profile.id ?? queryTargetUserId;
        const resolvedName = profile.name || profile.nickname || 'Usuario';
        const resolvedUsername = profile.nickname && profile.nickname !== profile.name
          ? profile.nickname
          : '';
        setLoadingTargetProfile(false);
        setTargetProfileError(null);
        handleStartConversation({
          id: resolvedId,
          name: resolvedName,
          username: resolvedUsername,
          specialty: profile.specialty || '',
          avatar: profile.avatar || '',
        });
      } catch (err) {
        if (cancelled) return;
        console.error('Error loading user profile for messaging:', {
          status: err?.response?.status ?? 'network_error',
        });
        setLoadingTargetProfile(false);
        setTargetProfileError('No se pudo cargar el perfil del usuario para iniciar la conversación.');
      }
    };

    openTargetThread();

    return () => {
      cancelled = true;
    };
  }, [
    queryTargetUserId,
    targetProfileRetryCount,
    loadingConversations,
    currentUser.id,
    conversations,
    handleSelectConversation,
    handleStartConversation,
  ]);

  // Handle retry
  const handleRetry = useCallback(() => {
    setError(null);
    setLoadingConversations(true);
    fetchConversations();
  }, [fetchConversations]);

  // Handle messages retry
  const handleMessagesRetry = useCallback(() => {
    if (selectedConversation) {
      fetchMessages(selectedConversation);
    }
  }, [selectedConversation, fetchMessages]);

  // Back to conversation list (mobile)
  const handleBackToList = useCallback(() => {
    messagesRequestIdRef.current += 1;
    setLoadingMessages(false);
    setLoadingOlderMessages(false);
    setOlderMessagesError(null);
    setHasOlderMessages(false);
    setHasNewMessages(false);
    setCurrentPage(1);
    currentPageRef.current = 1;
    setTargetProfileError(null);
    setLoadingTargetProfile(false);
    setShowMobileChat(false);
    setSelectedConversation(null);
    setMessages([]);
    setSyncWarning(false);
  }, []);

  // Focus input when conversation selected
  useEffect(() => {
    if (selectedConversation && inputRef.current) {
      inputRef.current.focus();
    }
  }, [selectedConversation]);

  const activeParticipantMeta = formatParticipantMeta(selectedConversation?.participant);

  return (
    <div className='v2-messaging-container'>
      {/* Sidebar - Conversation List */}
      <div className={`v2-messaging-sidebar ${showMobileChat ? 'mobile-hidden' : ''}`}>
        <div className='v2-messaging-sidebar-header'>
          <div className='v2-messaging-sidebar-title'>
            <i className='material-icons v2-text-primary' style={{ fontSize: '28px' }}>forum</i>
            <h2>Mensajes</h2>
          </div>
          <button
            ref={newChatButtonRef}
            type='button'
            className='v2-btn-tonal v2-messaging-new-chat-btn'
            onClick={handleOpenSearch}
            aria-label='Nueva conversación'
          >
            <i className='material-icons'>edit</i>
          </button>
        </div>

        <div className='v2-messaging-conversations-list'>
          {loadingConversations ? (
            <ConversationsSkeleton />
          ) : error && conversations.length === 0 ? (
            <ErrorState message={error} onRetry={handleRetry} />
          ) : conversations.length === 0 ? (
            <EmptyConversations />
          ) : (
            conversations.map(conv => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isSelected={
                  selectedConversation != null
                  && String(selectedConversation.participant.id) === String(conv.participant.id)
                }
                onSelect={handleSelectConversation}
              />
            ))
          )}
        </div>

        {/* Search Panel Overlay */}
        {showSearch && (
          <UserSearchPanel
            onClose={() => setShowSearch(false)}
            onSelectUser={handleSelectUserFromSearch}
            returnFocusRef={newChatButtonRef}
            shouldRestoreFocus={() => !selectingUserRef.current}
          />
        )}
      </div>

      {/* Chat Area */}
      <div className={`v2-messaging-chat ${!showMobileChat ? 'mobile-hidden' : ''}`}>
        {selectedConversation ? (
          <>
            {/* Chat Header */}
            <div className='v2-messaging-chat-header'>
              <button
                type='button'
                className='v2-btn-tonal v2-messaging-back-btn'
                onClick={handleBackToList}
                aria-label='Volver a conversaciones'
              >
                <i className='material-icons'>arrow_back</i>
              </button>
              <ParticipantAvatar participant={selectedConversation.participant} />
              <div className='v2-messaging-chat-header-info'>
                <h3>{selectedConversation.participant.name}</h3>
                {activeParticipantMeta && (
                  <span>{activeParticipantMeta}</span>
                )}
              </div>
              <button
                type='button'
                className='v2-btn-icon'
                onClick={() => history.push(`/perfil/publico/${selectedConversation.participant.id}`)}
                aria-label='Ver perfil'
              >
                <i className='material-icons'>person</i>
              </button>
            </div>

            {syncWarning && (
              <div className='v2-messaging-sync-banner' role='status'>
                <i className='material-icons' aria-hidden='true'>sync_problem</i>
                <span>Problemas de conexión. Reintentando sincronizar mensajes...</span>
              </div>
            )}

            {/* Messages Area */}
            <div className='v2-messaging-messages-wrapper'>
              <div
                ref={messagesAreaRef}
                className='v2-messaging-messages-area'
                onScroll={handleMessagesScroll}
              >
                {loadingMessages ? (
                  <MessagesSkeleton />
                ) : messagesError ? (
                  <ErrorState message={messagesError} onRetry={handleMessagesRetry} />
                ) : messages.length === 0 ? (
                  <div className='v2-messaging-empty-thread'>
                    <ParticipantAvatar participant={selectedConversation.participant} size='lg' />
                    <p className='v2-title-large v2-m-0 v2-messaging-empty-thread-name'>
                      {selectedConversation.participant.name}
                    </p>
                    {selectedConversation.participant.specialty && (
                      <span className='v2-messaging-empty-thread-specialty'>
                        {selectedConversation.participant.specialty}
                      </span>
                    )}
                    <p className='v2-body-medium v2-text-outline v2-m-0 v2-messaging-empty-thread-prompt'>
                      Envía el primer mensaje para iniciar la conversación.
                    </p>
                  </div>
                ) : (
                  <>
                    {olderMessagesError && (
                      <div className='v2-messaging-older-error-banner' role='alert'>
                        <div className='v2-messaging-older-error-copy'>
                          <i className='material-icons' aria-hidden='true'>cloud_off</i>
                          <span>{olderMessagesError}</span>
                        </div>
                        <button
                          type='button'
                          className='v2-messaging-older-retry-btn'
                          onClick={handleLoadOlderMessages}
                          disabled={loadingOlderMessages}
                        >
                          <i className='material-icons' aria-hidden='true'>refresh</i>
                          <span>{loadingOlderMessages ? 'Cargando...' : 'Reintentar'}</span>
                        </button>
                      </div>
                    )}
                    {!olderMessagesError && hasOlderMessages && messages.length >= MESSAGE_PAGE_SIZE && (
                      <div className='v2-messaging-load-older-wrap'>
                        <button
                          type='button'
                          className='v2-messaging-load-older-btn'
                          onClick={handleLoadOlderMessages}
                          disabled={loadingOlderMessages}
                        >
                          <i className='material-icons' aria-hidden='true'>history</i>
                          <span>{loadingOlderMessages ? 'Cargando...' : 'Cargar mensajes anteriores'}</span>
                        </button>
                      </div>
                    )}
                    {messages.map((msg, index) => {
                      const currentKey = getDateKey(msg.time);
                      const prevKey = index > 0 ? getDateKey(messages[index - 1].time) : '';
                      const showDivider = Boolean(currentKey) && currentKey !== prevKey;

                      return (
                        <Fragment key={msg.id}>
                          {showDivider && (
                            <div className='v2-messaging-date-separator'>
                              {formatDateDivider(msg.time)}
                            </div>
                          )}
                          <MessageBubble
                            message={msg}
                            isOwnMessage={msg.sender_id === 'me' || String(msg.sender_id) === String(currentUser.id)}
                            onRetry={handleRetryMessage}
                            onDismiss={handleDismissMessage}
                          />
                        </Fragment>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {hasNewMessages && (
                <button
                  type='button'
                  className='v2-messaging-new-messages-pill'
                  onClick={handleJumpToLatest}
                >
                  <span>Nuevos mensajes</span>
                  <i className='material-icons' aria-hidden='true'>arrow_downward</i>
                </button>
              )}
            </div>

            {/* Input Area */}
            <form className='v2-messaging-input-area' onSubmit={handleSendMessage}>
              <div className='v2-messaging-input-wrapper'>
                <input
                  ref={inputRef}
                  type='text'
                  className='v2-messaging-input'
                  placeholder='Escribe un mensaje...'
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  disabled={sendingMessage}
                  aria-label='Escribe un mensaje'
                />
              </div>
              <button
                type='submit'
                className='v2-btn-filled v2-messaging-send-btn'
                disabled={!newMessage.trim() || sendingMessage}
                aria-label='Enviar mensaje'
              >
                <i className='material-icons'>send</i>
              </button>
            </form>
          </>
        ) : loadingTargetProfile ? (
          <div className='v2-messaging-empty-chat' role='status' aria-label='Cargando perfil'>
            <i className='material-icons v2-rotate-animation'>refresh</i>
            <p className='v2-title-large v2-m-0'>Cargando conversación...</p>
          </div>
        ) : targetProfileError ? (
          <div className='v2-messaging-profile-error' role='alert'>
            <i className='material-icons v2-error-icon' aria-hidden='true'>cloud_off</i>
            <p className='v2-title-large v2-m-0'>No se pudo abrir la conversación</p>
            <p className='v2-body-medium v2-text-error v2-m-0'>{targetProfileError}</p>
            <div className='v2-messaging-profile-error-actions'>
              <button type='button' className='v2-btn-filled' onClick={handleRetryTargetProfile}>
                <i className='material-icons' aria-hidden='true'>refresh</i>
                Reintentar
              </button>
              <button type='button' className='v2-btn-tonal' onClick={handleSearchFromProfileError}>
                <i className='material-icons' aria-hidden='true'>search</i>
                Buscar usuario
              </button>
            </div>
          </div>
        ) : (
          /* No conversation selected */
          <div className='v2-messaging-empty-chat'>
            <i className='material-icons'>forum</i>
            <p className='v2-title-large v2-m-0'>
              Selecciona una conversación
            </p>
            <p className='v2-label-large v2-m-0'>
              Elige un chat de la lista o inicia uno nuevo
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default V2DirectMessaging;
