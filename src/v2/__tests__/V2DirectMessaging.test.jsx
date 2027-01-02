import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2DirectMessaging from '../pages/V2DirectMessaging';
import MessageService from '../../services/MessageService';
import UserService from '../../services/UserService';
import UnreadMessagesContext, {
  UnreadMessagesProvider,
  useUnreadMessages,
} from '../contexts/UnreadMessagesContext';

// Mock services
vi.mock('../../services/MessageService', () => ({
  default: {
    getConversations: vi.fn(),
    getUnreadSummary: vi.fn(),
    getConversation: vi.fn(),
    sendMessage: vi.fn()
  }
}));

vi.mock('../../services/UserService', () => ({
  default: {
    searchUsers: vi.fn(),
    getPublicProfile: vi.fn()
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getToken: vi.fn(() => 'test-token'),
    getUserInfo: vi.fn(() => ({ id: 1, name: 'Test User' }))
  }
}));

// Contrato real de GET /messages: contactos con preview y metadata
const mockConversations = [
  { id: 10, name: 'Dra. García', username: 'dra_garcia', specialty: 'Medicina Interna', last_message: '', last_message_time: null, unread_count: 0 },
  { id: 11, name: 'Dr. López', username: 'dr_lopez', specialty: 'Pediatría', last_message: '', last_message_time: null, unread_count: 0 }
];

// Contrato real de GET /messages/:user_id
const mockMessages = [
  { id: 101, content: '¡Hola! Bienvenido a la comunidad ENARM V2.', sender_id: 10, created_at: '2025-01-15T10:00:00Z' },
  { id: 102, content: 'Tengo una duda sobre el simulacro.', sender_id: 1, created_at: '2025-01-15T10:05:00Z' },
  { id: 103, content: 'Gracias por reportarlo.', sender_id: 10, created_at: '2025-01-15T10:10:00Z' }
];

const setDocumentHidden = (hidden) => {
  Object.defineProperty(document, 'hidden', {
    value: hidden,
    configurable: true,
  });
};

const spyOnPollTimer = () => {
  const scheduled = [];
  const originalSetTimeout = globalThis.setTimeout;
  const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation((handler, delay, ...args) => {
    if (delay === 5000) {
      scheduled.push(handler);
      return 1000 + scheduled.length;
    }
    return originalSetTimeout.call(globalThis, handler, delay, ...args);
  });
  return {
    scheduled,
    runNextPoll: async () => {
      const next = scheduled.shift();
      expect(next).toBeTypeOf('function');
      await act(async () => {
        await next();
      });
    },
    restore: () => spy.mockRestore(),
  };
};

describe('V2DirectMessaging', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setDocumentHidden(false);
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    MessageService.getConversations.mockResolvedValue({ data: mockConversations });
    MessageService.getConversation.mockResolvedValue({ data: mockMessages });
    MessageService.sendMessage.mockResolvedValue({
      data: { id: 500, content: 'Hola, necesito ayuda', sender_id: 1, created_at: '2025-01-15T10:15:00Z' }
    });
    UserService.searchUsers.mockResolvedValue({ data: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    setDocumentHidden(false);
    vi.restoreAllMocks();
    delete Element.prototype.scrollIntoView;
  });

  it('renders loading state initially', () => {
    MessageService.getConversations.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    expect(document.querySelector('.v2-messaging-container')).toBeDefined();
  });

  it('renders Mensajes header after loading', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    expect(await screen.findByText('Mensajes')).toBeDefined();
  });

  it('displays contacts from GET /messages with username preview', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    expect(screen.getByText('Dr. López')).toBeDefined();
    expect(screen.getByText('@dra_garcia')).toBeDefined();
    expect(screen.getByText('@dr_lopez')).toBeDefined();
    expect(screen.queryByText(/Modo de demostración/i)).toBeNull();
  });

  it('shows empty state when no conversations exist', async () => {
    MessageService.getConversations.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('No tienes conversaciones aún');
  });

  it('shows "Selecciona una conversación" when no chat is open', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Selecciona una conversación');
  });

  it('opens conversation and maps real message content/created_at', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    expect(await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.')).toBeDefined();
    expect(MessageService.getConversation).toHaveBeenCalledWith(10, { page: 1, per_page: 50 });
    const chatHeader = document.querySelector('.v2-messaging-chat-header-info h3');
    expect(chatHeader.textContent).toBe('Dra. García');
  });

  it('displays own and other message bubbles using sender_id', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Tengo una duda sobre el simulacro.');
    expect(document.querySelectorAll('.v2-messaging-bubble-container.own').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.v2-messaging-bubble-container.other').length).toBeGreaterThan(0);
  });

  it('sends a message with receiver_id/content API contract', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    const input = screen.getByPlaceholderText('Escribe un mensaje...');
    fireEvent.change(input, { target: { value: 'Hola, necesito ayuda' } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    await waitFor(() => {
      expect(MessageService.sendMessage).toHaveBeenCalledWith({
        receiver_id: 10,
        content: 'Hola, necesito ayuda'
      });
    });
  });

  it('keeps failed message visible with retry and dismiss actions', async () => {
    MessageService.sendMessage.mockRejectedValueOnce(new Error('Network error'));
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    const input = screen.getByPlaceholderText('Escribe un mensaje...');
    fireEvent.change(input, { target: { value: 'Mensaje fallido' } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo enviar');
    expect(alert.querySelector('.v2-messaging-bubble-error-label .material-icons').textContent).toBe('error_outline');
    expect(document.querySelector('.v2-messaging-bubble-container.failed')).not.toBeNull();
    expect(document.querySelector('.v2-messaging-bubble.failed').textContent).toContain('Mensaje fallido');
    expect(screen.getByText('Mensaje fallido')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toHaveClass('retry');
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeDefined();

    // Retry resends and replaces temporary bubble with saved server record
    MessageService.sendMessage.mockResolvedValueOnce({
      data: { id: 901, content: 'Mensaje fallido', sender_id: 1, created_at: '2025-01-15T10:20:00Z' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(MessageService.sendMessage).toHaveBeenCalledTimes(2);
    const bubbles = Array.from(document.querySelectorAll('.v2-messaging-bubble'));
    expect(bubbles.some((el) => el.textContent === 'Mensaje fallido')).toBe(true);
  });

  it('dismisses a failed message when clicking Descartar', async () => {
    MessageService.sendMessage.mockRejectedValueOnce(new Error('Network error'));
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    fireEvent.change(screen.getByPlaceholderText('Escribe un mensaje...'), {
      target: { value: 'Mensaje a descartar' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await waitFor(() => {
      expect(screen.queryByText('Mensaje a descartar')).toBeNull();
    });
  });

  it('disables send button when input is empty', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    expect(screen.getByRole('button', { name: /Enviar mensaje/i }).disabled).toBe(true);
  });

  it('shows conversation error with Reintentar and retries without mocks', async () => {
    MessageService.getConversations.mockRejectedValueOnce(new Error('Network error'));
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('No se pudieron cargar las conversaciones.');
    expect(screen.queryByText('Dra. García')).toBeNull();
    expect(screen.queryByText(/Modo de demostración/i)).toBeNull();

    MessageService.getConversations.mockResolvedValue({ data: mockConversations });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Dra. García')).toBeDefined();
    expect(MessageService.getConversations).toHaveBeenCalledTimes(2);
  });

  it('shows messages error with Reintentar and retries', async () => {
    MessageService.getConversation.mockRejectedValueOnce(new Error('Network error'));
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    expect(await screen.findByText('No se pudieron cargar los mensajes.')).toBeDefined();
    expect(screen.queryByText(/Modo de demostración/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.')).toBeDefined();
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
  });

  it('shows new conversation button and opens search panel', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Mensajes');
    fireEvent.click(screen.getByRole('button', { name: /Nueva conversación/i }));
    expect(await screen.findByText('Nueva conversación')).toBeDefined();
    expect(screen.getByPlaceholderText('Nombre o usuario...')).toBeDefined();
  });

  it('closes search panel when clicking close', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Mensajes');
    fireEvent.click(screen.getByRole('button', { name: /Nueva conversación/i }));
    await screen.findByText('Nueva conversación');
    fireEvent.click(screen.getByRole('button', { name: /Cerrar búsqueda/i }));
    await waitFor(() => {
      expect(screen.queryByText('Nueva conversación')).toBeNull();
    });
  });

  it('calls getConversations API on mount', async () => {
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Mensajes');
    expect(MessageService.getConversations).toHaveBeenCalled();
  });

  it('keeps polling beyond 50 messages by comparing the last message id and requests the newest page', async () => {
    const pollTimer = spyOnPollTimer();
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      id: 1000 + index,
      content: `Mensaje ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2025-01-15T10:00:00Z',
    }));
    const nextPage = [
      ...firstPage.slice(1),
      { id: 2000, content: 'Mensaje nuevo tras 50', sender_id: 10, created_at: '2025-01-15T10:10:00Z' },
    ];
    MessageService.getConversation
      .mockResolvedValueOnce({ data: firstPage })
      .mockResolvedValueOnce({ data: nextPage });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Mensaje 50');
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(1, 10, { page: 1, per_page: 50 });
    expect(pollTimer.scheduled).toHaveLength(1);

    await pollTimer.runNextPoll();

    expect(MessageService.getConversation).toHaveBeenNthCalledWith(
      2,
      10,
      { page: 1, per_page: 50 },
      { signal: expect.any(AbortSignal) }
    );
    expect(await screen.findByText('Mensaje nuevo tras 50')).toBeTruthy();
    expect(screen.queryByText('Mensaje 1')).toBeNull();
    expect(document.querySelectorAll('.v2-messaging-bubble').length).toBe(50);
    pollTimer.restore();
  });

  it('shows the friendly rate-limit message on 429 when sending', async () => {
    MessageService.sendMessage.mockRejectedValueOnce({
      response: { status: 429, headers: { 'Retry-After': '30' }, data: { error: 'slow down' } },
    });
    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    const input = screen.getByPlaceholderText('Escribe un mensaje...');
    fireEvent.change(input, { target: { value: 'Mensaje limitado' } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo enviar');
    expect(alert).toHaveTextContent('Demasiados intentos, espera un momento e intenta de nuevo en 30 segundos.');
    expect(alert).not.toHaveTextContent('slow down');
    expect(screen.getByText('Mensaje limitado')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeDefined();
  });

  it('searches peers via UserService.searchUsers, displays handle and specialty, and opens chat on click', async () => {
    UserService.searchUsers.mockResolvedValueOnce({
      data: [
        { id: 42, name: 'Dra. Ana López', username: 'ana_lopez', specialty: 'Medicina Interna', avatar: 'person' }
      ]
    });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Mensajes');
    fireEvent.click(screen.getByRole('button', { name: /Nueva conversación/i }));
    const searchInput = await screen.findByPlaceholderText('Nombre o usuario...');
    fireEvent.change(searchInput, { target: { value: 'Ana' } });

    expect(await screen.findByText('Dra. Ana López')).toBeDefined();
    expect(screen.getByText('@ana_lopez · Medicina Interna')).toBeDefined();
    expect(UserService.searchUsers).toHaveBeenCalledWith('Ana');

    fireEvent.click(screen.getByText('Dra. Ana López'));
    await waitFor(() => {
      expect(screen.queryByPlaceholderText('Nombre o usuario...')).toBeNull();
    });
    const chatHeader = document.querySelector('.v2-messaging-chat-header-info');
    expect(chatHeader).toHaveTextContent('Dra. Ana López');
    expect(chatHeader).toHaveTextContent('@ana_lopez · Medicina Interna');
    expect(chatHeader).not.toHaveTextContent('En línea');
  });

  it('shows search error state with working Reintentar button instead of empty label', async () => {
    UserService.searchUsers
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: [{ id: 55, name: 'Dr. Carlos Méndez', username: 'carlos_med', specialty: 'Pediatría' }]
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Mensajes');
    fireEvent.click(screen.getByRole('button', { name: /Nueva conversación/i }));
    fireEvent.change(await screen.findByPlaceholderText('Nombre o usuario...'), {
      target: { value: 'Carlos' }
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudieron buscar usuarios');
    expect(screen.queryByText('No se encontraron usuarios')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Dr. Carlos Méndez')).toBeDefined();
    expect(UserService.searchUsers).toHaveBeenCalledTimes(2);
  });

  it('reconciles polled server messages by ID while preserving local failed messages and surfacing sync banner on consecutive failures', async () => {
    const pollTimer = spyOnPollTimer();

    MessageService.sendMessage.mockRejectedValueOnce(new Error('Offline'));
    MessageService.getConversation
      .mockResolvedValueOnce({ data: mockMessages })
      .mockResolvedValueOnce({
        data: [
          ...mockMessages.slice(0, 2),
          { id: 103, content: 'Gracias por reportarlo (editado).', sender_id: 10, created_at: '2025-01-15T10:10:00Z' },
          { id: 104, content: 'Mensaje nuevo del servidor', sender_id: 10, created_at: '2025-01-15T10:12:00Z' }
        ]
      })
      .mockRejectedValueOnce(new Error('Timeout 1'))
      .mockRejectedValueOnce(new Error('Timeout 2'))
      .mockResolvedValueOnce({
        data: [
          ...mockMessages.slice(0, 2),
          { id: 103, content: 'Gracias por reportarlo (editado).', sender_id: 10, created_at: '2025-01-15T10:10:00Z' },
          { id: 104, content: 'Mensaje nuevo del servidor', sender_id: 10, created_at: '2025-01-15T10:12:00Z' }
        ]
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');

    // Create a local failed message
    fireEvent.change(screen.getByPlaceholderText('Escribe un mensaje...'), {
      target: { value: 'Local fallido' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    await screen.findByRole('alert');

    // Poll merges new + edited server messages without dropping the local failed message
    await pollTimer.runNextPoll();
    expect(screen.getByText('Mensaje nuevo del servidor')).toBeDefined();
    expect(screen.getByText('Gracias por reportarlo (editado).')).toBeDefined();
    expect(screen.getByText('Local fallido')).toBeDefined();

    // First poll error does not yet show banner; second consecutive failure shows it
    await pollTimer.runNextPoll();
    expect(screen.queryByText(/Problemas de conexión/i)).toBeNull();

    await pollTimer.runNextPoll();
    expect(screen.getByText(/Problemas de conexión/i)).toBeDefined();

    // Next successful poll clears the sync warning banner
    await pollTimer.runNextPoll();
    expect(screen.queryByText(/Problemas de conexión/i)).toBeNull();

    pollTimer.restore();
  });

  it('renders dynamic date dividers (Hoy, Ayer, older date) and displays participant metadata instead of En línea', async () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30).toISOString();
    const yesterdayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 21, 14).toISOString();
    const olderIso = '2024-03-10T14:00:00Z';

    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dr. Carlos Méndez',
          username: 'carlos_med',
          specialty: 'Pediatría',
          last_message: '¿Hacemos un simulacro?',
          last_message_time: todayIso,
          unread_count: 3
        }
      ]
    });
    MessageService.getConversation.mockResolvedValueOnce({
      data: [
        { id: 1, content: 'Mensaje antiguo', sender_id: 10, created_at: olderIso },
        { id: 2, content: 'Mensaje de ayer', sender_id: 10, created_at: yesterdayIso },
        { id: 3, content: 'Mensaje de hoy', sender_id: 1, created_at: todayIso }
      ]
    });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dr. Carlos Méndez');
    expect(screen.getByText('¿Hacemos un simulacro?')).toBeDefined();
    expect(screen.getByText('3')).toBeDefined();

    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Mensaje de hoy');

    const headerInfo = document.querySelector('.v2-messaging-chat-header-info');
    expect(headerInfo).toHaveTextContent('@carlos_med · Pediatría');
    expect(screen.queryByText(/En línea/i)).toBeNull();

    const separators = Array.from(document.querySelectorAll('.v2-messaging-date-separator')).map(
      (el) => el.textContent
    );
    expect(separators).toHaveLength(3);
    expect(separators[1]).toBe('Ayer');
    expect(separators[2]).toBe('Hoy');
    expect(separators[0]).toMatch(/2024/);
  });

  it('keeps an in-flight optimistic bubble visible when a poll returns without it', async () => {
    const pollTimer = spyOnPollTimer();
    let resolveSend;
    const sendPromise = new Promise((resolve) => { resolveSend = resolve; });
    MessageService.sendMessage.mockReturnValueOnce(sendPromise);

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');

    fireEvent.change(screen.getByPlaceholderText('Escribe un mensaje...'), {
      target: { value: 'Mensaje en vuelo' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    expect(screen.getByText('Mensaje en vuelo')).toBeDefined();
    expect(document.querySelector('.v2-messaging-bubble.sending')).not.toBeNull();

    await pollTimer.runNextPoll();
    expect(screen.getByText('Mensaje en vuelo')).toBeDefined();
    expect(document.querySelector('.v2-messaging-bubble.sending')).not.toBeNull();

    await act(async () => {
      resolveSend({
        data: { id: 600, content: 'Mensaje en vuelo', sender_id: 1, created_at: '2025-01-15T10:15:00Z' }
      });
      await sendPromise;
    });
    await waitFor(() => expect(document.querySelector('.v2-messaging-bubble.sending')).toBeNull());
    expect(Array.from(document.querySelectorAll('.v2-messaging-messages-area .v2-messaging-bubble'))
      .some((bubble) => bubble.textContent === 'Mensaje en vuelo')).toBe(true);
    pollTimer.restore();
  });

  it('ignores a stale initial message response after switching conversations quickly', async () => {
    let resolveFirst;
    const firstPromise = new Promise((resolve) => { resolveFirst = resolve; });
    MessageService.getConversation
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce({
        data: [{ id: 201, content: 'Mensaje de Dr. López', sender_id: 11, created_at: '2025-01-15T10:20:00Z' }]
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');
    const items = document.querySelectorAll('.v2-messaging-conversation-item');
    fireEvent.click(items[0]);
    fireEvent.click(items[1]);

    expect(await screen.findByText('Mensaje de Dr. López')).toBeDefined();
    await act(async () => {
      resolveFirst({
        data: [{ id: 199, content: 'Respuesta obsoleta de García', sender_id: 10, created_at: '2025-01-15T10:00:00Z' }]
      });
      await firstPromise;
    });
    expect(screen.queryByText('Respuesta obsoleta de García')).toBeNull();
    expect(screen.getByText('Mensaje de Dr. López')).toBeDefined();
  });

  it('pre-selects an existing conversation when ?userId= matches a contact', async () => {
    render(
      <MemoryRouter initialEntries={['/mensajes?userId=10']}>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    expect(await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.')).toBeDefined();
    expect(MessageService.getConversation).toHaveBeenCalledWith(10, { page: 1, per_page: 50 });
    expect(UserService.getPublicProfile).not.toHaveBeenCalled();
  });

  it('opens a new draft conversation from public profile when ?userId= is not in conversations', async () => {
    UserService.getPublicProfile.mockResolvedValue({
      data: {
        id: 42,
        name: 'Dra. Camila Morales',
        nickname: 'cmorales',
        specialty: 'Medicina Interna',
        avatar: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/mensajes?userId=42']}>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await waitFor(() => expect(UserService.getPublicProfile).toHaveBeenCalledWith('42'));
    expect(await screen.findByRole('heading', { name: 'Dra. Camila Morales' })).toBeDefined();
    expect(screen.getByText('@cmorales · Medicina Interna')).toBeDefined();
    expect(screen.getByPlaceholderText('Escribe un mensaje...')).toBeDefined();
  });

  it('ignores ?userId= when it matches the current authenticated user', async () => {
    render(
      <MemoryRouter initialEntries={['/mensajes?userId=1']}>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    expect(screen.getByText('Selecciona una conversación')).toBeDefined();
    expect(UserService.getPublicProfile).not.toHaveBeenCalled();
  });

  it('renders UserSearchPanel as an inline dialog that traps Tab, closes on Escape, and restores focus to the trigger button', async () => {
    document.body.style.overflow = 'auto';
    const { container } = render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');

    const newChatBtn = screen.getByRole('button', { name: 'Nueva conversación' });
    newChatBtn.focus();
    fireEvent.click(newChatBtn);

    const dialog = screen.getByRole('dialog', { name: 'Nueva conversación' });
    expect(container.contains(dialog)).toBe(true);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    // Inline mode does not lock body scroll or mark container inert
    expect(document.body.style.overflow).toBe('auto');
    expect(Boolean(container.inert)).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();

    const searchInput = screen.getByLabelText('Buscar usuario');
    const closeBtn = screen.getByRole('button', { name: 'Cerrar búsqueda' });
    expect(document.activeElement).toBe(searchInput);

    // Tab wraps from input -> closeBtn -> input
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(searchInput);

    // Escape closes panel and restores focus to new conversation trigger button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Nueva conversación' })).toBeNull();
    expect(document.activeElement).toBe(newChatBtn);

    document.body.style.overflow = '';
  });

  it('keeps focus on the message input when selecting a user from UserSearchPanel', async () => {
    UserService.searchUsers.mockResolvedValue({
      data: [{ id: 77, name: 'Dr. Rivera', username: 'dr_rivera', specialty: 'Cardiología' }],
    });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );
    await screen.findByText('Dra. García');

    const newChatBtn = screen.getByRole('button', { name: 'Nueva conversación' });
    fireEvent.click(newChatBtn);

    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'Rivera' } });
    const resultBtn = await screen.findByRole('button', { name: /Dr\. Rivera/i });
    fireEvent.click(resultBtn);

    expect(screen.queryByRole('dialog', { name: 'Nueva conversación' })).toBeNull();
    const messageInput = screen.getByPlaceholderText('Escribe un mensaje...');
    expect(document.activeElement).toBe(messageInput);
    expect(document.activeElement).not.toBe(newChatBtn);
  });

  it('renders circular img avatars for valid HTTP(S) URLs, falls back on error, and blocks non-HTTP schemes across sidebar, search, and header', async () => {
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dra. Sofía Mendoza',
          username: 'sofiam',
          specialty: 'Cardiología',
          avatar: 'https://cdn.example.com/sofia.jpg',
          last_message: 'Hola',
          last_message_time: '2025-01-15T14:22:00Z',
          unread_count: 0,
        },
        {
          id: 11,
          name: 'Dr. Carlos Herrera',
          username: 'cherrera',
          specialty: 'Nefrología',
          avatar: 'javascript:alert(1)',
          last_message: 'Buenas',
          last_message_time: '2025-01-15T13:50:00Z',
          unread_count: 0,
        },
        {
          id: 12,
          name: 'Dr.',
          username: '',
          specialty: '',
          avatar: '',
          last_message: 'Sin iniciales',
          last_message_time: '2025-01-15T12:00:00Z',
          unread_count: 0,
        },
      ],
    });
    UserService.searchUsers.mockResolvedValueOnce({
      data: [
        {
          id: 99,
          name: 'Dra. Elena Ríos',
          username: 'erios',
          specialty: 'Neurología',
          avatar: 'https://cdn.example.com/elena.jpg',
        },
      ],
    });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. Sofía Mendoza');

    // Valid HTTPS URL renders <img> in sidebar
    const sidebarImg = document.querySelector('.v2-messaging-conversation-item img.v2-messaging-avatar-img');
    expect(sidebarImg).not.toBeNull();
    expect(sidebarImg.getAttribute('src')).toBe('https://cdn.example.com/sofia.jpg');

    // Non-HTTP javascript: scheme does not render <img> and falls back to initials (CH)
    const items = document.querySelectorAll('.v2-messaging-conversation-item');
    expect(items[1].querySelector('img')).toBeNull();
    expect(items[1].querySelector('.v2-messaging-avatar-initials').textContent).toBe('CH');

    // Honorific-only name with no initials falls back to person icon
    expect(items[2].querySelector('img')).toBeNull();
    expect(items[2].querySelector('.v2-messaging-avatar .material-icons').textContent).toBe('person');

    // Broken image URL falls back cleanly to initials (SM) on error
    fireEvent.error(sidebarImg);
    expect(items[0].querySelector('img')).toBeNull();
    expect(items[0].querySelector('.v2-messaging-avatar-initials').textContent).toBe('SM');

    // Opening conversation renders avatar image in chat header
    fireEvent.click(items[0]);
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    const headerImg = document.querySelector('.v2-messaging-chat-header img.v2-messaging-avatar-img');
    expect(headerImg).not.toBeNull();
    expect(headerImg.getAttribute('src')).toBe('https://cdn.example.com/sofia.jpg');

    // UserSearchPanel renders avatar image for valid URL
    fireEvent.click(screen.getByRole('button', { name: 'Nueva conversación' }));
    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'Elena' } });
    await screen.findByText('Dra. Elena Ríos');
    const searchImg = document.querySelector('.v2-messaging-search-result-item img.v2-messaging-avatar-img');
    expect(searchImg).not.toBeNull();
    expect(searchImg.getAttribute('src')).toBe('https://cdn.example.com/elena.jpg');
  });

  it('moves conversation to the top of the sidebar immediately after sending a message', async () => {
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dra. García',
          username: 'dra_garcia',
          specialty: 'Medicina Interna',
          last_message: 'Más reciente',
          last_message_time: '2025-01-15T12:00:00Z',
          unread_count: 0,
        },
        {
          id: 11,
          name: 'Dr. López',
          username: 'dr_lopez',
          specialty: 'Pediatría',
          last_message: 'Más antiguo',
          last_message_time: '2025-01-15T09:00:00Z',
          unread_count: 0,
        },
      ],
    });
    MessageService.sendMessage.mockResolvedValueOnce({
      data: { id: 700, content: 'Mensaje nuevo para López', sender_id: 1, created_at: '2025-01-15T15:00:00Z' },
    });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dr. López');
    let names = Array.from(document.querySelectorAll('.v2-messaging-conversation-name')).map((el) => el.textContent);
    expect(names).toEqual(['Dra. García', 'Dr. López']);

    // Select second conversation (Dr. López) and send a message
    fireEvent.click(document.querySelectorAll('.v2-messaging-conversation-item')[1]);
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    fireEvent.change(screen.getByPlaceholderText('Escribe un mensaje...'), {
      target: { value: 'Mensaje nuevo para López' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));

    await waitFor(() => {
      names = Array.from(document.querySelectorAll('.v2-messaging-conversation-name')).map((el) => el.textContent);
      expect(names).toEqual(['Dr. López', 'Dra. García']);
    });
  });

  it('avoids forced scroll jumps while scrolled up during polling and shows Nuevos mensajes pill', async () => {
    const pollTimer = spyOnPollTimer();

    MessageService.getConversation
      .mockResolvedValueOnce({ data: mockMessages })
      .mockResolvedValueOnce({
        data: [
          ...mockMessages,
          { id: 104, content: 'Mensaje mientras lees historial', sender_id: 10, created_at: '2025-01-15T10:15:00Z' },
        ],
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Gracias por reportarlo.');

    // Simulate user scrolling up far from the bottom
    const area = document.querySelector('.v2-messaging-messages-area');
    Object.defineProperty(area, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(area, 'scrollTop', { value: 100, writable: true, configurable: true });
    fireEvent.scroll(area);

    Element.prototype.scrollIntoView.mockClear();

    await pollTimer.runNextPoll();

    expect(screen.getByText('Mensaje mientras lees historial')).toBeDefined();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();

    const pill = screen.getByRole('button', { name: /Nuevos mensajes/i });
    expect(pill).toBeDefined();

    // Clicking Nuevos mensajes jumps to bottom and dismisses the pill
    fireEvent.click(pill);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Nuevos mensajes/i })).toBeNull();

    // Scrolling upward again before the next poll must not trigger a forced scroll
    Object.defineProperty(area, 'scrollTop', { value: 100, writable: true, configurable: true });
    fireEvent.scroll(area);
    Element.prototype.scrollIntoView.mockClear();

    MessageService.getConversation.mockResolvedValueOnce({
      data: [
        ...mockMessages,
        { id: 104, content: 'Mensaje mientras lees historial', sender_id: 10, created_at: '2025-01-15T10:15:00Z' },
        { id: 105, content: 'Segundo mensaje mientras lees arriba', sender_id: 10, created_at: '2025-01-15T10:20:00Z' },
      ],
    });

    await pollTimer.runNextPoll();

    expect(screen.getByText('Segundo mensaje mientras lees arriba')).toBeDefined();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Nuevos mensajes/i })).toBeDefined();

    pollTimer.restore();
  });

  it('discards out-of-order poll responses after loading older history so newer messages stay at the bottom', async () => {
    const pollTimer = spyOnPollTimer();

    const page1 = Array.from({ length: 50 }, (_, index) => ({
      id: 100 + index,
      content: `Reciente ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2025-01-15T10:00:00Z',
    }));
    const page2 = [
      { id: 98, content: 'Antiguo 1', sender_id: 10, created_at: '2025-01-14T09:00:00Z' },
      { id: 99, content: 'Antiguo 2', sender_id: 1, created_at: '2025-01-14T09:05:00Z' },
    ];
    const newerPage1 = [
      ...page1.slice(1),
      { id: 150, content: 'Mensaje más reciente', sender_id: 10, created_at: '2025-01-15T10:30:00Z' },
    ];

    let resolveFirstPoll;
    let resolveSecondPoll;
    const firstPollPromise = new Promise((resolve) => { resolveFirstPoll = resolve; });
    const secondPollPromise = new Promise((resolve) => { resolveSecondPoll = resolve; });

    MessageService.getConversation
      .mockResolvedValueOnce({ data: page1 })
      .mockResolvedValueOnce({ data: page2 })
      .mockReturnValueOnce(firstPollPromise)
      .mockReturnValueOnce(secondPollPromise);

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Reciente 50');

    // Load older history page first
    fireEvent.click(screen.getByRole('button', { name: /Cargar mensajes anteriores/i }));
    await screen.findByText('Antiguo 1');

    // Start first poll, then quickly hide and show the tab to abort it and trigger a fresh catch-up poll
    const firstPollHandler = pollTimer.scheduled.shift();
    const firstPollExecution = firstPollHandler();

    setDocumentHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    setDocumentHidden(false);
    document.dispatchEvent(new Event('visibilitychange'));

    // Resolve the newer second poll first
    await act(async () => {
      resolveSecondPoll({ data: newerPage1 });
      await secondPollPromise;
    });

    const bubblesAfterSecond = Array.from(document.querySelectorAll('.v2-messaging-bubble')).map((el) => el.textContent);
    expect(bubblesAfterSecond[0]).toBe('Antiguo 1');
    expect(bubblesAfterSecond[bubblesAfterSecond.length - 1]).toBe('Mensaje más reciente');

    // Resolve the stale first poll afterward — it must be ignored rather than reordering Mensaje más reciente
    await act(async () => {
      resolveFirstPoll({ data: page1 });
      await firstPollExecution;
    });

    const bubblesAfterStaleFirst = Array.from(document.querySelectorAll('.v2-messaging-bubble')).map((el) => el.textContent);
    expect(bubblesAfterStaleFirst).toEqual(bubblesAfterSecond);
    expect(bubblesAfterStaleFirst[bubblesAfterStaleFirst.length - 1]).toBe('Mensaje más reciente');

    pollTimer.restore();
  });

  it('applies valid polling responses that take longer than a polling interval while still discarding responses after switching threads', async () => {
    const pollTimer = spyOnPollTimer();

    const initialMessages = [
      { id: 101, content: 'Mensaje inicial', sender_id: 10, created_at: '2025-01-15T10:00:00Z' },
    ];
    const slowPoll1Data = [
      ...initialMessages,
      { id: 102, content: 'Respuesta lenta 1', sender_id: 10, created_at: '2025-01-15T10:05:00Z' },
    ];
    const slowPoll2Data = [
      ...slowPoll1Data,
      { id: 103, content: 'Respuesta lenta 2', sender_id: 10, created_at: '2025-01-15T10:10:00Z' },
    ];
    const staleThreadData = [
      ...slowPoll2Data,
      { id: 104, content: 'Mensaje de hilo anterior', sender_id: 10, created_at: '2025-01-15T10:15:00Z' },
    ];
    const otherThreadMessages = [
      { id: 201, content: 'Hola desde Dr. López', sender_id: 11, created_at: '2025-01-15T10:20:00Z' },
    ];

    let resolvePoll1;
    let resolvePoll2;
    let resolvePoll3;
    const poll1Promise = new Promise((resolve) => { resolvePoll1 = resolve; });
    const poll2Promise = new Promise((resolve) => { resolvePoll2 = resolve; });
    const poll3Promise = new Promise((resolve) => { resolvePoll3 = resolve; });

    MessageService.getConversation
      .mockResolvedValueOnce({ data: initialMessages })
      .mockReturnValueOnce(poll1Promise)
      .mockReturnValueOnce(poll2Promise)
      .mockReturnValueOnce(poll3Promise)
      .mockResolvedValueOnce({ data: otherThreadMessages });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    const conversationItems = document.querySelectorAll('.v2-messaging-conversation-item');
    fireEvent.click(conversationItems[0]);
    await screen.findByText('Mensaje inicial');

    // Poll 1 stays in flight; no second poll is scheduled until Poll 1 settles
    const poll1Execution = pollTimer.scheduled.shift()();
    expect(pollTimer.scheduled).toHaveLength(0);

    await act(async () => {
      resolvePoll1({ data: slowPoll1Data });
      await poll1Execution;
    });
    expect(screen.getByText('Respuesta lenta 1')).toBeDefined();
    expect(pollTimer.scheduled).toHaveLength(1);

    // Poll 2 runs after Poll 1 completes
    const poll2Execution = pollTimer.scheduled.shift()();
    expect(pollTimer.scheduled).toHaveLength(0);

    await act(async () => {
      resolvePoll2({ data: slowPoll2Data });
      await poll2Execution;
    });
    expect(screen.getByText('Respuesta lenta 2')).toBeDefined();

    // Start Poll 3, then switch to Dr. López while Poll 3 from Dra. García is still in flight
    const poll3Execution = pollTimer.scheduled.shift()();
    const poll3Signal = MessageService.getConversation.mock.calls[3][2]?.signal;
    expect(poll3Signal?.aborted).toBe(false);

    fireEvent.click(conversationItems[1]);
    expect(poll3Signal?.aborted).toBe(true);
    await screen.findByText('Hola desde Dr. López');

    await act(async () => {
      resolvePoll3({ data: staleThreadData });
      await poll3Execution;
    });
    expect(screen.queryByText('Mensaje de hilo anterior')).toBeNull();
    expect(screen.getByText('Hola desde Dr. López')).toBeDefined();

    pollTimer.restore();
  });

  it('enables Cargar mensajes anteriores when a 49-message thread grows to 51 via polling and keeps it hidden after history is exhausted', async () => {
    const pollTimer = spyOnPollTimer();

    const initial49 = Array.from({ length: 49 }, (_, index) => ({
      id: index + 1,
      content: `Mensaje ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2025-01-15T10:00:00Z',
    }));
    const poll50 = [
      ...initial49,
      { id: 50, content: 'Mensaje 50', sender_id: 10, created_at: '2025-01-15T10:05:00Z' },
    ];
    const poll51Window = [
      ...poll50.slice(1),
      { id: 51, content: 'Mensaje 51', sender_id: 10, created_at: '2025-01-15T10:10:00Z' },
    ];
    const olderPage2 = [
      { id: 1, content: 'Mensaje 1', sender_id: 1, created_at: '2025-01-15T10:00:00Z' },
    ];

    MessageService.getConversation
      .mockResolvedValueOnce({ data: initial49 })
      .mockResolvedValueOnce({ data: poll50 })
      .mockResolvedValueOnce({ data: poll51Window })
      .mockResolvedValueOnce({ data: olderPage2 })
      .mockResolvedValueOnce({ data: poll51Window });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Mensaje 49');
    expect(screen.queryByRole('button', { name: /Cargar mensajes anteriores/i })).toBeNull();

    // Poll fills page 1 to 50 messages -> button becomes available
    await pollTimer.runNextPoll();
    expect(screen.getByText('Mensaje 50')).toBeDefined();
    expect(screen.getByRole('button', { name: /Cargar mensajes anteriores/i })).toBeDefined();

    // Next poll shifts window to messages 2..51 (51 total) -> button remains available
    await pollTimer.runNextPoll();
    expect(screen.getByText('Mensaje 51')).toBeDefined();
    expect(screen.queryByText('Mensaje 1')).toBeNull();
    const loadOlderBtn = screen.getByRole('button', { name: /Cargar mensajes anteriores/i });
    expect(loadOlderBtn).toBeDefined();

    // Loading page 2 restores Mensaje 1 and exhausts history (< 50 items)
    fireEvent.click(loadOlderBtn);
    expect(await screen.findByText('Mensaje 1')).toBeDefined();
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(4, 10, { page: 2, per_page: 50 });
    expect(screen.queryByRole('button', { name: /Cargar mensajes anteriores/i })).toBeNull();

    // Subsequent poll must keep exhausted history hidden and retain Mensaje 1
    await pollTimer.runNextPoll();
    expect(screen.queryByRole('button', { name: /Cargar mensajes anteriores/i })).toBeNull();
    expect(screen.getByText('Mensaje 1')).toBeDefined();
    expect(document.querySelectorAll('.v2-messaging-bubble')).toHaveLength(51);

    pollTimer.restore();
  });

  it('loads older messages with deduplication, preserves scroll offset, and hides button when page returns fewer than 50 items', async () => {
    const pollTimer = spyOnPollTimer();

    const page1 = Array.from({ length: 50 }, (_, index) => ({
      id: 100 + index,
      content: `Reciente ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2025-01-15T10:00:00Z',
    }));
    const page2 = [
      { id: 98, content: 'Antiguo 1', sender_id: 10, created_at: '2025-01-14T09:00:00Z' },
      { id: 99, content: 'Antiguo 2', sender_id: 1, created_at: '2025-01-14T09:05:00Z' },
      // Intentional duplicate of first item in page 1 to verify deduplication
      { id: 100, content: 'Reciente 1', sender_id: 1, created_at: '2025-01-15T10:00:00Z' },
    ];

    MessageService.getConversation
      .mockResolvedValueOnce({ data: page1 })
      .mockResolvedValueOnce({ data: page2 })
      .mockResolvedValueOnce({ data: page1 });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await screen.findByText('Reciente 50');

    const loadOlderBtn = screen.getByRole('button', { name: /Cargar mensajes anteriores/i });
    expect(loadOlderBtn).toBeDefined();

    const area = document.querySelector('.v2-messaging-messages-area');
    Object.defineProperty(area, 'scrollHeight', {
      get: () => 1000 + Math.max(0, area.querySelectorAll('.v2-messaging-bubble').length - 50) * 175,
      configurable: true,
    });
    Object.defineProperty(area, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(area, 'scrollTop', { value: 20, writable: true, configurable: true });
    fireEvent.scroll(area);

    fireEvent.click(loadOlderBtn);

    expect(await screen.findByText('Antiguo 1')).toBeDefined();
    expect(screen.getByText('Antiguo 2')).toBeDefined();
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(2, 10, { page: 2, per_page: 50 });

    // Deduplicated total: 50 + 2 unique older = 52
    expect(document.querySelectorAll('.v2-messaging-bubble')).toHaveLength(52);
    // Scroll position preserved: prevScrollTop (20) + delta (350) = 370
    expect(area.scrollTop).toBe(370);
    // Button hides because page 2 returned fewer than 50 items
    expect(screen.queryByRole('button', { name: /Cargar mensajes anteriores/i })).toBeNull();

    // Subsequent poll preserves older loaded messages
    await pollTimer.runNextPoll();
    expect(screen.getByText('Antiguo 1')).toBeDefined();
    expect(document.querySelectorAll('.v2-messaging-bubble')).toHaveLength(52);

    pollTimer.restore();
  });

  it('shows Spanish error view with Reintentar and Buscar usuario when ?userId= profile load fails', async () => {
    UserService.getPublicProfile
      .mockRejectedValueOnce(new Error('Not found'))
      .mockResolvedValueOnce({
        data: {
          id: 999,
          name: 'Dr. Recuperado',
          nickname: 'recuperado',
          specialty: 'Cirugía General',
          avatar: null,
        },
      });

    render(
      <MemoryRouter initialEntries={['/mensajes?userId=999']}>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo abrir la conversación');
    expect(alert).toHaveTextContent('No se pudo cargar el perfil del usuario');
    expect(screen.queryByText('Selecciona una conversación')).toBeNull();

    // Buscar usuario button opens the search panel
    fireEvent.click(screen.getByRole('button', { name: /Buscar usuario/i }));
    expect(await screen.findByRole('dialog', { name: 'Nueva conversación' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Cerrar búsqueda/i }));

    // Reintentar retries profile fetch and opens the draft thread
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByRole('heading', { name: 'Dr. Recuperado' })).toBeDefined();
    expect(UserService.getPublicProfile).toHaveBeenCalledTimes(2);
  });

  it('renders an empty-thread welcome state when a selected conversation has zero messages', async () => {
    MessageService.getConversation.mockResolvedValueOnce({ data: [] });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));

    expect(await screen.findByText('Envía el primer mensaje para iniciar la conversación.')).toBeDefined();
    const emptyThread = document.querySelector('.v2-messaging-empty-thread');
    expect(emptyThread).not.toBeNull();
    expect(emptyThread).toHaveTextContent('Dra. García');
    expect(emptyThread).toHaveTextContent('Medicina Interna');
    expect(emptyThread.querySelector('.v2-messaging-avatar')).not.toBeNull();
  });

  it('refreshes the conversation sidebar every 15 seconds, reorders peers, updates unread badges, and preserves active thread and unsent drafts', async () => {
    const sidebarIntervals = [];
    const originalSetInterval = globalThis.setInterval;
    const intervalSpy = vi.spyOn(globalThis, 'setInterval').mockImplementation((handler, delay) => {
      if (delay === 15000) {
        sidebarIntervals.push(handler);
        return 5678;
      }
      return originalSetInterval.call(globalThis, handler, delay);
    });

    const refreshUnreadSummary = vi.fn();
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dra. García',
          username: 'dra_garcia',
          specialty: 'Medicina Interna',
          last_message: 'Hola',
          last_message_time: '2026-12-30T10:00:00Z',
          unread_count: 1,
        },
        {
          id: 11,
          name: 'Dr. López',
          username: 'dr_lopez',
          specialty: 'Pediatría',
          last_message: 'Nos vemos',
          last_message_time: '2026-12-30T09:00:00Z',
          unread_count: 0,
        },
      ],
    });
    UserService.searchUsers.mockResolvedValueOnce({
      data: [{ id: 99, name: 'Dra. Nueva', username: 'dra_nueva', specialty: 'Neurología' }],
    });

    render(
      <UnreadMessagesContext.Provider
        value={{
          totalUnread: 1,
          unreadConversationsCount: 1,
          latestMessageAt: null,
          refreshUnreadSummary,
        }}
      >
        <MemoryRouter>
          <V2DirectMessaging />
        </MemoryRouter>
      </UnreadMessagesContext.Provider>
    );

    await screen.findByText('Dra. García');
    expect(refreshUnreadSummary).not.toHaveBeenCalled();

    // Select Dra. García -> refreshes server unread summary and sidebar counts after confirmed read
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dra. García',
          username: 'dra_garcia',
          specialty: 'Medicina Interna',
          last_message: 'Hola',
          last_message_time: '2026-12-30T10:00:00Z',
          unread_count: 0,
        },
        {
          id: 11,
          name: 'Dr. López',
          username: 'dr_lopez',
          specialty: 'Pediatría',
          last_message: 'Nos vemos',
          last_message_time: '2026-12-30T09:00:00Z',
          unread_count: 0,
        },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conversación con Dra. García' }));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    expect(refreshUnreadSummary).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      const draItem = screen.getByRole('button', { name: 'Conversación con Dra. García' });
      expect(draItem.querySelector('.v2-messaging-unread-badge')).toBeNull();
    });

    // Type a draft message in the active chat input to ensure sidebar poll does not disrupt it
    const chatInput = screen.getByPlaceholderText('Escribe un mensaje...');
    fireEvent.change(chatInput, { target: { value: 'Borrador en curso' } });

    // Trigger 15-second sidebar poll where Dr. López sent a new message
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 11,
          name: 'Dr. López',
          username: 'dr_lopez',
          specialty: 'Pediatría',
          last_message: '¿Revisamos el caso de pediatría hoy?',
          last_message_time: '2026-12-30T10:40:00Z',
          unread_count: 2,
        },
        {
          id: 10,
          name: 'Dra. García',
          username: 'dra_garcia',
          specialty: 'Medicina Interna',
          last_message: 'Hola',
          last_message_time: '2026-12-30T10:00:00Z',
          unread_count: 0,
        },
      ],
    });

    expect(sidebarIntervals.length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      await sidebarIntervals[sidebarIntervals.length - 1]();
    });

    await screen.findByText('¿Revisamos el caso de pediatría hoy?');
    const items = [...document.querySelectorAll('.v2-messaging-conversation-item')];
    expect(items[0]).toHaveTextContent('Dr. López');
    expect(items[0].querySelector('.v2-messaging-unread-badge')?.textContent).toBe('2');
    expect(items[1]).toHaveTextContent('Dra. García');
    expect(items[1]).toHaveClass('selected');
    expect(items[1].querySelector('.v2-messaging-unread-badge')).toBeNull();
    expect(chatInput.value).toBe('Borrador en curso');
    // Sidebar refresh must not recalculate or overwrite the global unread counter from page 1
    expect(refreshUnreadSummary).toHaveBeenCalledTimes(1);

    intervalSpy.mockRestore();
  });

  it('keeps server-returned sidebar unread_count for the active conversation when unread messages remain on older pages until those pages are loaded', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      id: 300 + index,
      content: `Reciente ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2026-12-30T10:00:00Z',
    }));
    const secondPage = [
      { id: 200, content: 'No leído antiguo 1', sender_id: 10, created_at: '2026-12-29T09:00:00Z' },
      { id: 201, content: 'No leído antiguo 2', sender_id: 10, created_at: '2026-12-29T09:05:00Z' },
      { id: 202, content: 'No leído antiguo 3', sender_id: 10, created_at: '2026-12-29T09:10:00Z' },
    ];

    const draGarciaConv = (unreadCount) => ({
      id: 10,
      name: 'Dra. García',
      username: 'dra_garcia',
      specialty: 'Medicina Interna',
      last_message: 'Último mensaje',
      last_message_time: '2026-12-30T10:00:00Z',
      unread_count: unreadCount,
    });

    MessageService.getConversations
      .mockResolvedValueOnce({ data: [draGarciaConv(5)] })
      .mockResolvedValueOnce({ data: [draGarciaConv(3)] })
      .mockResolvedValueOnce({ data: [draGarciaConv(3)] })
      .mockResolvedValueOnce({ data: [draGarciaConv(0)] });

    MessageService.getConversation
      .mockResolvedValueOnce({ data: firstPage })
      .mockResolvedValueOnce({ data: secondPage });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    const draItemInitial = screen.getByRole('button', { name: 'Conversación con Dra. García' });
    expect(draItemInitial.querySelector('.v2-messaging-unread-badge')?.textContent).toBe('5');

    // Opening page 1 only marks page 1 read on the server; 3 unread messages remain on older pages
    fireEvent.click(draItemInitial);
    await screen.findByText('Reciente 50');

    await waitFor(() => {
      const draItemAfterPage1 = screen.getByRole('button', { name: 'Conversación con Dra. García' });
      expect(draItemAfterPage1).toHaveClass('selected');
      expect(draItemAfterPage1.querySelector('.v2-messaging-unread-badge')?.textContent).toBe('3');
    });

    // Background sidebar refresh while active thread is open must keep server count (3), not force 0
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(3);
    });
    expect(
      screen.getByRole('button', { name: 'Conversación con Dra. García' })
        .querySelector('.v2-messaging-unread-badge')?.textContent
    ).toBe('3');

    // Loading page 2 marks the remaining older unread messages as read -> server now returns 0
    fireEvent.click(screen.getByRole('button', { name: /Cargar mensajes anteriores/i }));
    await screen.findByText('No leído antiguo 1');

    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(4);
      expect(
        screen.getByRole('button', { name: 'Conversación con Dra. García' })
          .querySelector('.v2-messaging-unread-badge')
      ).toBeNull();
    });
  });

  it('does not change the sidebar unread_count when loading a conversation fails, including across sidebar refreshes', async () => {
    const draGarciaConv = (unreadCount) => ({
      id: 10,
      name: 'Dra. García',
      username: 'dra_garcia',
      specialty: 'Medicina Interna',
      last_message: 'Hola',
      last_message_time: '2026-12-30T10:00:00Z',
      unread_count: unreadCount,
    });

    MessageService.getConversations
      .mockResolvedValueOnce({ data: [draGarciaConv(4)] })
      .mockResolvedValueOnce({ data: [draGarciaConv(4)] })
      .mockResolvedValueOnce({ data: [draGarciaConv(0)] });

    MessageService.getConversation
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: mockMessages });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    const draItem = screen.getByRole('button', { name: 'Conversación con Dra. García' });
    expect(draItem.querySelector('.v2-messaging-unread-badge')?.textContent).toBe('4');

    // Opening conversation fails -> sidebar count stays 4 and no post-read sidebar refresh is fired
    fireEvent.click(draItem);
    await screen.findByText('No se pudieron cargar los mensajes.');
    expect(MessageService.getConversations).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Conversación con Dra. García' })
        .querySelector('.v2-messaging-unread-badge')?.textContent
    ).toBe('4');

    // A sidebar refresh while the failed conversation is still selected must preserve server count (4)
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.getByRole('button', { name: 'Conversación con Dra. García' })
        .querySelector('.v2-messaging-unread-badge')?.textContent
    ).toBe('4');

    // Retrying succeeds -> server confirms read and returns 0
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');
    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(3);
      expect(
        screen.getByRole('button', { name: 'Conversación con Dra. García' })
          .querySelector('.v2-messaging-unread-badge')
      ).toBeNull();
    });
  });

  it('keeps server unread summary as source of truth when unread conversations exist outside the first inbox page and refreshes it after a confirmed read', async () => {
    const GlobalUnreadProbe = () => {
      const { totalUnread, unreadConversationsCount } = useUnreadMessages();
      return (
        <div>
          <span data-testid="global-total-unread">{totalUnread}</span>
          <span data-testid="global-unread-convos">{unreadConversationsCount}</span>
        </div>
      );
    };

    // Server summary includes 1 unread message on page 1 (Dra. García) + 4 unread messages across 2 peers outside page 1
    MessageService.getUnreadSummary.mockResolvedValueOnce({
      data: {
        total_unread: 5,
        unread_conversations_count: 3,
        latest_message_at: '2026-12-30T10:42:00Z',
      },
    });
    // First page of GET /messages only returns 1 unread conversation
    MessageService.getConversations.mockResolvedValueOnce({
      data: [
        {
          id: 10,
          name: 'Dra. García',
          username: 'dra_garcia',
          specialty: 'Medicina Interna',
          last_message: 'Hola',
          last_message_time: '2026-12-30T10:00:00Z',
          unread_count: 1,
        },
        {
          id: 11,
          name: 'Dr. López',
          username: 'dr_lopez',
          specialty: 'Pediatría',
          last_message: 'Nos vemos',
          last_message_time: '2026-12-30T09:00:00Z',
          unread_count: 0,
        },
      ],
    });

    render(
      <UnreadMessagesProvider>
        <GlobalUnreadProbe />
        <MemoryRouter>
          <V2DirectMessaging />
        </MemoryRouter>
      </UnreadMessagesProvider>
    );

    await screen.findByText('Dra. García');
    await waitFor(() => {
      expect(screen.getByTestId('global-total-unread').textContent).toBe('5');
      expect(screen.getByTestId('global-unread-convos').textContent).toBe('3');
    });

    // If opening the thread fails, read is NOT confirmed: neither global counter nor sidebar badge is cleared
    MessageService.getConversation.mockRejectedValueOnce(new Error('Network error'));
    fireEvent.click(screen.getByRole('button', { name: 'Conversación con Dra. García' }));
    await screen.findByText('No se pudieron cargar los mensajes.');

    expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('global-total-unread').textContent).toBe('5');
    expect(screen.getByTestId('global-unread-convos').textContent).toBe('3');
    const draGarciaItemBeforeRetry = screen.getByRole('button', { name: 'Conversación con Dra. García' });
    expect(draGarciaItemBeforeRetry.querySelector('.v2-messaging-unread-badge')?.textContent).toBe('1');

    // Once GET /messages/:user_id succeeds (confirmed read), server summary is refreshed and retains unread counts outside page 1
    MessageService.getConversation.mockResolvedValueOnce({ data: mockMessages });
    MessageService.getUnreadSummary.mockResolvedValueOnce({
      data: {
        total_unread: 4,
        unread_conversations_count: 2,
        latest_message_at: '2026-12-30T10:30:00Z',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await screen.findByText('¡Hola! Bienvenido a la comunidad ENARM V2.');

    await waitFor(() => {
      expect(MessageService.getUnreadSummary).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('global-total-unread').textContent).toBe('4');
      expect(screen.getByTestId('global-unread-convos').textContent).toBe('2');
    });
    const draGarciaItemAfterRead = screen.getByRole('button', { name: 'Conversación con Dra. García' });
    expect(draGarciaItemAfterRead.querySelector('.v2-messaging-unread-badge')).toBeNull();
  });

  it('preserves unsent draft conversation and existing messages on window focus refresh and refresh errors', async () => {
    UserService.getPublicProfile.mockResolvedValueOnce({
      data: {
        id: 77,
        name: 'Dr. Borrador',
        nickname: 'borrador',
        specialty: 'Cardiología',
        avatar: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/mensajes?userId=77']}>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByRole('heading', { name: 'Dr. Borrador' });
    expect(screen.getByRole('button', { name: 'Conversación con Dr. Borrador' })).toBeInTheDocument();

    // Window focus triggers sidebar refresh; server does not have the unsent draft yet
    MessageService.getConversations.mockResolvedValueOnce({
      data: mockConversations,
    });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('button', { name: 'Conversación con Dr. Borrador' })).toBeInTheDocument();

    // Sidebar refresh failure must not clear existing sidebar items
    MessageService.getConversations.mockRejectedValueOnce(new Error('Offline'));
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: 'Conversación con Dr. Borrador' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conversación con Dra. García' })).toBeInTheDocument();
  });

  it('allows the initial inbox load to finish and clears the loading indicator when returning to the tab while loading', async () => {
    let resolveInitialLoad;
    const initialLoadPromise = new Promise((resolve) => {
      resolveInitialLoad = resolve;
    });

    MessageService.getConversations
      .mockReturnValueOnce(initialLoadPromise)
      .mockResolvedValueOnce({
        data: [
          ...mockConversations,
          {
            id: 12,
            name: 'Dra. Morales',
            username: 'dra_morales',
            specialty: 'Cirugía',
            last_message: 'Nuevo mensaje tras refresco',
            last_message_time: '2025-01-15T11:00:00Z',
            unread_count: 1,
          },
        ],
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    // Loading skeleton is visible while initial inbox request is still pending
    expect(document.querySelector('.v2-messaging-skeleton')).not.toBeNull();
    expect(MessageService.getConversations).toHaveBeenCalledTimes(1);

    // User leaves and returns to the tab / focuses window while initial load is in flight
    setDocumentHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    // Background refresh does not supersede or duplicate the in-flight initial load
    expect(MessageService.getConversations).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.v2-messaging-skeleton')).not.toBeNull();

    // Once the initial load resolves, the skeleton clears and conversations render
    await act(async () => {
      resolveInitialLoad({ data: mockConversations });
      await initialLoadPromise;
    });

    expect(document.querySelector('.v2-messaging-skeleton')).toBeNull();
    expect(screen.getByRole('button', { name: 'Conversación con Dra. García' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conversación con Dr. López' })).toBeInTheDocument();

    // Subsequent focus refreshes continue working normally after the initial load settles
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(MessageService.getConversations).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole('button', { name: 'Conversación con Dra. Morales' })).toBeInTheDocument();
  });

  it('renders an inline error alert with Reintentar when loading older messages fails and loads page 2 on retry', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      id: 200 + index,
      content: `Reciente ${index + 1}`,
      sender_id: index % 2 === 0 ? 1 : 10,
      created_at: '2026-12-30T10:00:00Z',
    }));
    const secondPage = [
      { id: 100, content: 'Mensaje antiguo 1', sender_id: 10, created_at: '2026-12-29T09:00:00Z' },
      { id: 101, content: 'Mensaje antiguo 2', sender_id: 1, created_at: '2026-12-29T09:05:00Z' },
    ];

    MessageService.getConversation
      .mockResolvedValueOnce({ data: firstPage })
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: secondPage });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await screen.findByText('Dra. García');
    fireEvent.click(screen.getByRole('button', { name: 'Conversación con Dra. García' }));
    await screen.findByText('Reciente 50');

    const loadOlderBtn = screen.getByRole('button', { name: /Cargar mensajes anteriores/i });
    fireEvent.click(loadOlderBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudieron cargar los mensajes anteriores');
    // Existing loaded messages remain intact
    expect(screen.getByText('Reciente 1')).toBeInTheDocument();
    expect(screen.getByText('Reciente 50')).toBeInTheDocument();
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(2, 10, { page: 2, per_page: 50 });

    // Click Reintentar -> fetches page 2 and prepends older messages
    const retryBtn = screen.getByRole('button', { name: /Reintentar/i });
    fireEvent.click(retryBtn);

    expect(await screen.findByText('Mensaje antiguo 1')).toBeInTheDocument();
    expect(screen.getByText('Mensaje antiguo 2')).toBeInTheDocument();
    expect(screen.queryByText('No se pudieron cargar los mensajes anteriores')).toBeNull();
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(3, 10, { page: 2, per_page: 50 });
  });

  it('pauses polling when the tab is hidden (0 requests over 60s) and resumes immediately on visibilitychange', async () => {
    vi.useFakeTimers();
    const resumedMessages = [
      ...mockMessages,
      { id: 104, content: 'Mensaje al volver a la pestaña', sender_id: 10, created_at: '2025-01-15T10:15:00Z' },
    ];
    MessageService.getConversation
      .mockResolvedValueOnce({ data: mockMessages })
      .mockResolvedValueOnce({ data: resumedMessages })
      .mockResolvedValue({ data: resumedMessages });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    // Hide the tab and advance 60 seconds -> 0 background poll requests
    setDocumentHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    // Return to the tab -> immediate catch-up poll runs without waiting 5s
    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
    expect(MessageService.getConversation).toHaveBeenNthCalledWith(
      2,
      10,
      { page: 1, per_page: 50 },
      { signal: expect.any(AbortSignal) }
    );
    expect(screen.getByText('Mensaje al volver a la pestaña')).toBeDefined();

    // Next poll runs 5 seconds after catch-up poll settled
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(3);
  });

  it('skips initial poll scheduling when the tab is already hidden until visibilitychange makes it visible', async () => {
    vi.useFakeTimers();
    setDocumentHidden(true);

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
  });

  it('allows at most one in-flight poll request when responses take 8 seconds', async () => {
    vi.useFakeTimers();
    let activeRequests = 0;
    let maxActiveRequests = 0;
    let resolveSlowPoll;

    MessageService.getConversation
      .mockResolvedValueOnce({ data: mockMessages })
      .mockImplementationOnce(() => {
        activeRequests += 1;
        maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
        return new Promise((resolve) => {
          resolveSlowPoll = (value) => {
            activeRequests -= 1;
            resolve(value);
          };
        });
      })
      .mockImplementation(() => {
        activeRequests += 1;
        maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
        return Promise.resolve({ data: mockMessages }).finally(() => {
          activeRequests -= 1;
        });
      });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    // First poll fires at 5s and remains pending for 8s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
    expect(activeRequests).toBe(1);

    // Even after 8 more seconds (past POLL_INTERVAL), no overlapping poll is started
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
    expect(maxActiveRequests).toBe(1);

    // Once the slow poll finishes, the next poll is scheduled 5s later
    await act(async () => {
      resolveSlowPoll({ data: mockMessages });
      await Promise.resolve();
    });
    expect(activeRequests).toBe(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(3);
    expect(maxActiveRequests).toBe(1);
  });

  it('aborts active poll requests on hide, thread switch, and unmount without showing syncWarning', async () => {
    vi.useFakeTimers();
    const capturedSignals = [];

    MessageService.getConversation.mockImplementation((_userId, _params, options) => {
      if (!options?.signal) {
        return Promise.resolve({ data: mockMessages });
      }
      const { signal } = options;
      capturedSignals.push(signal);
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('canceled');
          err.code = 'ERR_CANCELED';
          err.name = 'CanceledError';
          reject(err);
        });
      });
    });

    const { unmount } = render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    const conversationItems = document.querySelectorAll('.v2-messaging-conversation-item');
    fireEvent.click(conversationItems[0]);
    await act(async () => {
      await Promise.resolve();
    });

    // 1) Abort on tab hide (repeated twice to ensure failure counter is NOT incremented)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(capturedSignals).toHaveLength(1);
    expect(capturedSignals[0].aborted).toBe(false);

    setDocumentHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(capturedSignals[0].aborted).toBe(true);

    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(capturedSignals).toHaveLength(2);
    expect(capturedSignals[1].aborted).toBe(false);

    setDocumentHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(capturedSignals[1].aborted).toBe(true);
    expect(screen.queryByText(/Problemas de conexión/i)).toBeNull();
    expect(console.error).not.toHaveBeenCalled();

    // 2) Abort on thread switch
    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(capturedSignals).toHaveLength(3);
    expect(capturedSignals[2].aborted).toBe(false);

    fireEvent.click(conversationItems[1]);
    await act(async () => {
      await Promise.resolve();
    });
    expect(capturedSignals[2].aborted).toBe(true);
    expect(screen.queryByText(/Problemas de conexión/i)).toBeNull();
    expect(console.error).not.toHaveBeenCalled();

    // 3) Abort on unmount
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(capturedSignals).toHaveLength(4);
    expect(capturedSignals[3].aborted).toBe(false);

    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(capturedSignals[3].aborted).toBe(true);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('does not reset the new poll timer when a previously aborted poll settles after hiding and showing the tab quickly', async () => {
    vi.useFakeTimers();
    let rejectStaleAbortedPoll;
    let firstPollSignal;
    const resumedMessages = [
      ...mockMessages,
      { id: 105, content: 'Mensaje tras volver rápido', sender_id: 10, created_at: '2025-01-15T10:16:00Z' },
    ];

    MessageService.getConversation
      .mockResolvedValueOnce({ data: mockMessages })
      .mockImplementationOnce((_userId, _params, options) => {
        firstPollSignal = options?.signal;
        return new Promise((_resolve, reject) => {
          rejectStaleAbortedPoll = reject;
        });
      })
      .mockResolvedValueOnce({ data: resumedMessages })
      .mockResolvedValue({ data: resumedMessages });

    render(
      <MemoryRouter>
        <V2DirectMessaging />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(document.querySelector('.v2-messaging-conversation-item'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(1);

    // Start first poll (stays pending even after abort)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(2);
    expect(firstPollSignal).toBeInstanceOf(AbortSignal);
    expect(firstPollSignal.aborted).toBe(false);

    // Hide tab (aborts poll #1, whose promise remains pending) and quickly show tab again
    setDocumentHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(firstPollSignal.aborted).toBe(true);

    setDocumentHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    // Catch-up poll #2 ran and completed, scheduling the next poll for 5000ms later
    expect(MessageService.getConversation).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Mensaje tras volver rápido')).toBeDefined();

    // Advance 3000ms into the new cycle, then let the stale aborted poll #1 finally settle
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(3);

    await act(async () => {
      const abortErr = new Error('canceled');
      abortErr.code = 'ERR_CANCELED';
      abortErr.name = 'CanceledError';
      rejectStaleAbortedPoll(abortErr);
      await Promise.resolve();
    });

    // Advance the remaining 2000ms: poll #3 must fire on schedule (timer was NOT reset to +5000ms)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1999);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(MessageService.getConversation).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/Problemas de conexión/i)).toBeNull();
    expect(console.error).not.toHaveBeenCalled();
  });
});
