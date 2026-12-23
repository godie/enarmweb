import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2ErrorReview from '../pages/V2ErrorReview';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService', () => ({
  default: {
    getErrorSummary: vi.fn(),
  },
}));

const mockSummary = {
  mostFailedSpecialties: [
    { id: 'esp1', name: 'Cardiología', count: 2 },
    { id: 'esp2', name: 'Pediatría', count: 1 },
  ],
  recentFailedQuestions: [
    {
      id: 'q101',
      question: 'Paciente masculino de 45 años con dolor precordial opresivo',
      correctAnswer: 'Infarto Agudo al Miocardio',
      userAnswer: 'Angina Inestable',
      explanation: 'La elevación del segmento ST indica oclusión coronaria completa.',
    },
    {
      id: 'q102',
      question: 'Mujer de 28 años con presión arterial 160/110 mmHg',
      correctAnswer: 'Sulfato de Magnesio',
      userAnswer: 'Hidralazina IV',
      explanation: '',
    },
  ],
};

const renderPage = () => render(
  <MemoryRouter>
    <V2ErrorReview />
  </MemoryRouter>
);

describe('V2ErrorReview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.getErrorSummary.mockResolvedValue({ data: mockSummary });
  });

  it('renders loading skeleton initially', () => {
    ExamService.getErrorSummary.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(document.querySelector('.v2-error-review-container')).toBeDefined();
  });

  it('renders header and real summary data from /v2/errors/summary', async () => {
    renderPage();
    expect(await screen.findByText('Revisión de Errores')).toBeDefined();
    expect(screen.getByText('Debilidades por Especialidad')).toBeDefined();
    expect(screen.getAllByText('Cardiología').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pediatría').length).toBeGreaterThan(0);
    expect(screen.getByText('Preguntas Falladas (2)')).toBeDefined();
    expect(screen.getByText('Angina Inestable')).toBeDefined();
    expect(screen.getByText('Infarto Agudo al Miocardio')).toBeDefined();
    expect(ExamService.getErrorSummary).toHaveBeenCalledTimes(1);
  });

  it('expands a failed question to show neutral empty-state copy instead of Próximamente when explanation is blank', async () => {
    renderPage();
    await screen.findByText('Angina Inestable');

    const cards = document.querySelectorAll('article.v2-card-elevated');
    expect(cards.length).toBe(2);
    expect(cards[1].getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(cards[1]);
    await waitFor(() => {
      expect(cards[1].getAttribute('aria-expanded')).toBe('true');
      expect(screen.getByText('Esta pregunta aún no cuenta con explicación clínica.')).toBeDefined();
    });
    expect(screen.queryByText('Próximamente')).toBeNull();
  });

  it('expands long multi-paragraph explanations without a fixed maxHeight cap and supports keyboard toggle', async () => {
    const longExplanation = [
      'El sulfato de magnesio es el fármaco de primera línea para la profilaxis y tratamiento de las convulsiones en la preeclampsia con datos de severidad.',
      'Antihipertensivos como la hidralazina IV o el labetalol controlan las cifras tensionales severas pero no previenen la progresión a eclampsia.',
      'Durante su administración es indispensable vigilar reflejos osteotendinosos, frecuencia respiratoria y gasto urinario.',
    ].join('\n\n');

    ExamService.getErrorSummary.mockResolvedValueOnce({
      data: {
        ...mockSummary,
        recentFailedQuestions: [
          {
            ...mockSummary.recentFailedQuestions[1],
            explanation: longExplanation,
          },
        ],
      },
    });

    renderPage();
    await screen.findByText('Hidralazina IV');

    const card = document.querySelector('article.v2-card-elevated');
    const collapsePanel = card.querySelector('.v2-error-explanation-collapse');
    expect(collapsePanel).not.toBeNull();
    expect(collapsePanel.classList.contains('is-expanded')).toBe(false);
    expect(collapsePanel.style.maxHeight).toBe('');

    fireEvent.keyDown(card, { key: 'Enter' });
    await waitFor(() => {
      expect(card.getAttribute('aria-expanded')).toBe('true');
      expect(collapsePanel.classList.contains('is-expanded')).toBe(true);
    });
    expect(collapsePanel.style.maxHeight).toBe('');
    expect(screen.getByText(/El sulfato de magnesio es el fármaco de primera línea/)).toBeDefined();
    expect(screen.getByText(/vigilar reflejos osteotendinosos/)).toBeDefined();

    fireEvent.keyDown(card, { key: ' ' });
    await waitFor(() => {
      expect(card.getAttribute('aria-expanded')).toBe('false');
      expect(collapsePanel.classList.contains('is-expanded')).toBe(false);
    });
  });

  it('shows empty state when the API summary is empty (no mock errors)', async () => {
    ExamService.getErrorSummary.mockResolvedValueOnce({
      data: { mostFailedSpecialties: [], recentFailedQuestions: [] },
    });
    renderPage();

    expect(await screen.findByText('¡Excelente trabajo!')).toBeDefined();
    expect(screen.queryByText(/Preguntas Falladas/)).toBeNull();
    expect(screen.queryByText('Angina Inestable')).toBeNull();
  });

  it('shows error state without mock data on API failure and retries', async () => {
    ExamService.getErrorSummary.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar los errores')).toBeDefined();
    expect(screen.queryByText('Angina Inestable')).toBeNull();
    expect(screen.queryByText(/datos de demostración/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => {
      expect(ExamService.getErrorSummary).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Angina Inestable')).toBeDefined();
  });

  it('shows back to dashboard link and update button', async () => {
    renderPage();
    await screen.findByText('Angina Inestable');
    expect(screen.getByText('Volver al Inicio')).toBeDefined();
    expect(screen.getByText('Actualizar')).toBeDefined();
  });

  it('passes weakest specialty query param when clicking Practicar Especialidad Débil', async () => {
    const history = createMemoryHistory({ initialEntries: ['/errores'] });
    render(
      <Router history={history}>
        <V2ErrorReview />
      </Router>
    );

    await screen.findByText('Angina Inestable');
    fireEvent.click(screen.getByRole('button', { name: /Practicar Especialidad Débil/i }));

    expect(history.location.pathname).toBe('/practica');
    expect(history.location.search).toBe('?especialidad=1');
    expect(history.location.state).toEqual({ from: 'errores' });
  });

  it('allows clicking any specialty progress row to practice that specialty', async () => {
    const history = createMemoryHistory({ initialEntries: ['/errores'] });
    render(
      <Router history={history}>
        <V2ErrorReview />
      </Router>
    );

    await screen.findByText('Angina Inestable');
    fireEvent.click(screen.getByRole('button', { name: /Practicar Pediatría/i }));

    expect(history.location.pathname).toBe('/practica');
    expect(history.location.search).toBe('?especialidad=2');
    expect(history.location.state).toEqual({ from: 'errores' });
  });

  it('uses semantic CSS tokens for specialty progress bars instead of hardcoded hex', async () => {
    renderPage();
    await screen.findByText('Angina Inestable');
    const bars = document.querySelectorAll('#error-weaknesses-list .v2-linear-progress-bar');
    expect(bars.length).toBeGreaterThan(0);
    bars.forEach((bar) => {
      expect(bar.style.backgroundColor).toMatch(/^var\(--v2-specialty-/);
    });
  });
});
