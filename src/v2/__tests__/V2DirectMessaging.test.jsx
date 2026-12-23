import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2DirectMessaging from '../pages/V2DirectMessaging';
import MessageService from '../../services/MessageService';
import UserService from '../../services/UserService';

// Mock services
vi.mock('../../services/MessageService', () => ({
  default: {
    getConversations: vi.fn(),
    getConversation: vi.fn(),
    sendMessage: vi.fn()
  }
}));

vi.mock('../../services/UserService', () => ({
  default: {
    getPublicProfile: vi.fn()
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getToken: vi.fn(() => 'test-token'),
    getUserInfo: vi.fn(() => ({ id: 1, name: 'Test User' }))
  }
}));

// Contrato real de GET /messages: contactos {id, name, username}
const mockConversations = [
  { id: 10, name: 'Dra. García', username: 'dra_garcia' },
  { id: 11, name: 'Dr. López', username: 'dr_lopez' }
];

// Contrato real de GET /messages/:user_id
const mockMessages = [
  { id: 101, content: '¡Hola! Bienvenido a la comunidad ENARM V2.', sender_id: 10, created_at: '2025-01-15T10:00:00Z' },
  { id: 102, content: 'Tengo una duda sobre el simulacro.', sender_id: 1, created_at: '2025-01-15T10:05:00Z' },
  { id: 103, content: 'Gracias por reportarlo.', sender_id: 10, created_at: '2025-01-15T10:10:00Z' }
];

describe('V2DirectMessaging', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    MessageService.getConversations.mockResolvedValue({ data: mockConversations });
    MessageService.getConversation.mockResolvedValue({ data: mockMessages });
    MessageService.sendMessage.mockResolvedValue({ data: { success: true } });
    UserService.getPublicProfile.mockRejectedValue(new Error('Not found'));
  });

  afterEach(() => {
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

  it('removes optimistic message and restores text when send fails', async () => {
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
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Escribe un mensaje...').value).toBe('Mensaje fallido');
    });
    expect(screen.queryByText('Mensaje fallido')).toBeNull();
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
    expect(screen.getByPlaceholderText('Nombre o correo electrónico...')).toBeDefined();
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
    const intervals = [];
    const originalSetInterval = globalThis.setInterval;
    const intervalSpy = vi.spyOn(globalThis, 'setInterval').mockImplementation((handler, delay) => {
      if (delay === 5000) {
        intervals.push(handler);
        return 1234;
      }
      return originalSetInterval.call(globalThis, handler, delay);
    });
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
    expect(intervals).toHaveLength(1);

    await act(async () => {
      await intervals[0]();
    });

    expect(MessageService.getConversation).toHaveBeenNthCalledWith(2, 10, { page: 1, per_page: 50 });
    expect(await screen.findByText('Mensaje nuevo tras 50')).toBeTruthy();
    expect(screen.queryByText('Mensaje 1')).toBeNull();
    expect(document.querySelectorAll('.v2-messaging-bubble').length).toBe(50);
    intervalSpy.mockRestore();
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
    expect(alert).toHaveTextContent('Demasiados intentos, espera un momento e intenta de nuevo en 30 segundos.');
    expect(alert).not.toHaveTextContent('slow down');
    expect(screen.getByPlaceholderText('Escribe un mensaje...').value).toBe('Mensaje limitado');
    expect(screen.queryByText('Mensaje limitado')).toBeNull();
  });
});
