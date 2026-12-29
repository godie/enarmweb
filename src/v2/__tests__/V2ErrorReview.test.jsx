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
      specialty: 'Cardiología',
      category_id: 1,
      clinical_case_id: 42,
    },
    {
      id: 'q102',
      question: 'Mujer de 28 años con presión arterial 160/110 mmHg',
      correctAnswer: 'Sulfato de Magnesio',
      userAnswer: 'Hidralazina IV',
      explanation: '',
      specialty: 'Ginecología y Obstetricia',
      category_id: 2,
      clinical_case_id: null,
    },
  ],
  totalFailedCount: 3,
  totalSpecialtiesCount: 2,
  hasMoreQuestions: false,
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

  it('expands a failed question via dedicated toggle button to show neutral empty-state copy when explanation is blank', async () => {
    renderPage();
    await screen.findByText('Angina Inestable');

    const cards = document.querySelectorAll('article.v2-card-elevated');
    expect(cards.length).toBe(2);
    expect(cards[1].getAttribute('role')).toBeNull();
    expect(cards[1].getAttribute('tabindex')).toBeNull();

    const toggleButtons = screen.getAllByRole('button', { name: /Ver explicación/i });
    expect(toggleButtons.length).toBe(2);
    expect(toggleButtons[1].getAttribute('aria-expanded')).toBe('false');
    expect(toggleButtons[1].getAttribute('aria-controls')).toBe('error-explanation-q102');

    fireEvent.click(toggleButtons[1]);
    await waitFor(() => {
      expect(toggleButtons[1].getAttribute('aria-expanded')).toBe('true');
      expect(screen.getByText('Esta pregunta aún no cuenta con explicación clínica.')).toBeDefined();
    });
    expect(screen.queryByText('Próximamente')).toBeNull();
  });

  it('expands long multi-paragraph explanations without a fixed maxHeight cap and keeps explanation open when clicking inside explanation text', async () => {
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
    expect(card.getAttribute('role')).toBeNull();
    expect(card.getAttribute('tabindex')).toBeNull();

    const collapsePanel = card.querySelector('.v2-error-explanation-collapse');
    expect(collapsePanel).not.toBeNull();
    expect(collapsePanel.classList.contains('is-expanded')).toBe(false);
    expect(collapsePanel.style.maxHeight).toBe('');

    const toggleButton = screen.getByRole('button', { name: /Ver explicación/i });
    expect(toggleButton.tagName).toBe('BUTTON');
    expect(toggleButton.getAttribute('type')).toBe('button');
    expect(toggleButton.getAttribute('aria-controls')).toBe(collapsePanel.id);

    // Open via dedicated toggle button (supports mouse & native keyboard Enter/Space)
    toggleButton.focus();
    fireEvent.click(toggleButton);
    await waitFor(() => {
      expect(toggleButton.getAttribute('aria-expanded')).toBe('true');
      expect(collapsePanel.classList.contains('is-expanded')).toBe(true);
    });
    expect(collapsePanel.style.maxHeight).toBe('');
    const explanationParagraph = screen.getByText(/El sulfato de magnesio es el fármaco de primera línea/);
    expect(explanationParagraph).toBeDefined();
    expect(screen.getByText(/vigilar reflejos osteotendinosos/)).toBeDefined();

    // Clicking or selecting inside the explanation body must NOT collapse the card
    fireEvent.mouseDown(explanationParagraph);
    fireEvent.click(explanationParagraph);
    fireEvent.click(card);
    expect(toggleButton.getAttribute('aria-expanded')).toBe('true');
    expect(collapsePanel.classList.contains('is-expanded')).toBe(true);

    // Clicking the toggle button again collapses the explanation
    fireEvent.click(screen.getByRole('button', { name: /Ocultar explicación/i }));
    await waitFor(() => {
      expect(toggleButton.getAttribute('aria-expanded')).toBe('false');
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

  it('displays exact totalFailedCount in KPI card and truncation label when totalSpecialtiesCount exceeds 5', async () => {
    ExamService.getErrorSummary.mockResolvedValueOnce({
      data: {
        mostFailedSpecialties: [
          { id: 'esp1', name: 'Cardiología', count: 6 },
          { id: 'esp2', name: 'Ginecología y Obstetricia', count: 5 },
          { id: 'esp3', name: 'Pediatría', count: 4 },
          { id: 'esp4', name: 'Neurología', count: 3 },
          { id: 'esp5', name: 'Endocrinología', count: 2 },
        ],
        recentFailedQuestions: mockSummary.recentFailedQuestions,
        totalFailedCount: 24,
        totalSpecialtiesCount: 8,
        hasMoreQuestions: true,
      },
    });

    renderPage();
    expect(await screen.findByText('24')).toBeDefined();
    expect(screen.getByText('Errores totales')).toBeDefined();
    expect(screen.getByText('Mostrando top 5 de 8 especialidades')).toBeDefined();
    expect(screen.getByText('Mostrando 2 de 24')).toBeDefined();
  });

  it('renders specialty badges colored with semantic tokens and navigates to /caso/:identificador on Practicar caso', async () => {
    const history = createMemoryHistory({ initialEntries: ['/errores'] });
    render(
      <Router history={history}>
        <V2ErrorReview />
      </Router>
    );

    await screen.findByText('Angina Inestable');

    const badges = document.querySelectorAll('.v2-error-specialty-badge');
    expect(badges.length).toBe(2);
    expect(badges[0].textContent).toBe('Cardiología');
    expect(badges[0].style.color).toBe('var(--v2-specialty-cardiology)');
    expect(badges[1].textContent).toBe('Ginecología y Obstetricia');
    expect(badges[1].style.color).toBe('var(--v2-specialty-obgyn)');

    const practiceCaseButtons = screen.getAllByRole('button', { name: /Practicar caso/i });
    expect(practiceCaseButtons.length).toBe(1);

    fireEvent.click(practiceCaseButtons[0]);
    expect(history.location.pathname).toBe('/caso/42');
  });

  it('hides Practicar caso and renders specialty practice fallback link when clinical_case_id is null', async () => {
    renderPage();
    await screen.findByText('Hidralazina IV');

    const cards = document.querySelectorAll('article.v2-card-elevated');
    // Card 1 has clinical_case_id: 42 -> Practicar caso button
    expect(cards[0].textContent).toContain('Practicar caso');
    // Card 2 has clinical_case_id: null, category_id: 2 -> specialty fallback link, no Practicar caso
    expect(cards[1].textContent).not.toContain('Practicar caso');
    const fallbackLink = cards[1].querySelector('a[href="/practica?especialidad=2"]');
    expect(fallbackLink).not.toBeNull();
    expect(fallbackLink.textContent).toContain('Practicar especialidad');
  });

  it('appends additional failed questions on Cargar más click', async () => {
    ExamService.getErrorSummary
      .mockResolvedValueOnce({
        data: {
          ...mockSummary,
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: true,
        },
      })
      .mockResolvedValueOnce({
        data: {
          mostFailedSpecialties: mockSummary.mostFailedSpecialties,
          recentFailedQuestions: [
            {
              id: 'q103',
              question: 'Paciente pediátrico con estridor inspiratorio agudo',
              correctAnswer: 'Laringotraqueobronquitis (Crup)',
              userAnswer: 'Epiglotitis',
              explanation: 'El crup suele presentar tos perruna y signo de la aguja.',
              specialty: 'Pediatría',
              category_id: 3,
              clinical_case_id: 99,
            },
          ],
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: false,
        },
      });

    renderPage();
    expect(await screen.findByText('Mostrando 2 de 4')).toBeDefined();

    const loadMoreBtn = screen.getByRole('button', { name: /Cargar más/i });
    fireEvent.click(loadMoreBtn);

    expect(await screen.findByText('Laringotraqueobronquitis (Crup)')).toBeDefined();
    expect(ExamService.getErrorSummary).toHaveBeenLastCalledWith({ offset: 2, limit: 10 });
    expect(document.querySelectorAll('article.v2-card-elevated').length).toBe(3);
    expect(screen.queryByRole('button', { name: /Cargar más/i })).toBeNull();
  });

  it('ignores a stale pending pagination response if Actualizar refreshes the list first', async () => {
    let resolvePendingPage;
    const pendingPagePromise = new Promise((resolve) => {
      resolvePendingPage = resolve;
    });

    const refreshedQuestion = {
      id: 'q201',
      question: 'Paciente con crisis hipertensiva recién agregada',
      correctAnswer: 'Labetalol IV',
      userAnswer: 'Captopril sublingual',
      explanation: 'El labetalol IV permite titulación controlada.',
      specialty: 'Cardiología',
      category_id: 1,
      clinical_case_id: 77,
    };

    ExamService.getErrorSummary
      .mockResolvedValueOnce({
        data: {
          ...mockSummary,
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: true,
        },
      })
      .mockReturnValueOnce(pendingPagePromise)
      .mockResolvedValueOnce({
        data: {
          mostFailedSpecialties: mockSummary.mostFailedSpecialties,
          recentFailedQuestions: [refreshedQuestion, mockSummary.recentFailedQuestions[0]],
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: true,
        },
      });

    renderPage();
    expect(await screen.findByText('Mostrando 2 de 4')).toBeDefined();

    // Start loading next page, then immediately trigger Actualizar before it resolves
    fireEvent.click(screen.getByRole('button', { name: /Cargar más/i }));
    fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }));

    // Wait for refreshed list to render
    expect(await screen.findByText('Labetalol IV')).toBeDefined();
    expect(screen.getByText('Mostrando 2 de 4')).toBeDefined();

    // Now resolve the stale pagination response with hasMoreQuestions: false
    resolvePendingPage({
      data: {
        mostFailedSpecialties: mockSummary.mostFailedSpecialties,
        recentFailedQuestions: [
          {
            id: 'q103',
            question: 'Pregunta de página anterior que ya no corresponde',
            correctAnswer: 'Respuesta Obsoleta',
            userAnswer: 'Error Obsoleto',
            explanation: '',
            specialty: 'Pediatría',
            category_id: 3,
            clinical_case_id: 99,
          },
        ],
        totalFailedCount: 4,
        totalSpecialtiesCount: 2,
        hasMoreQuestions: false,
      },
    });

    await Promise.resolve();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cargar más/i }).disabled).toBe(false);
    });

    expect(screen.queryByText('Respuesta Obsoleta')).toBeNull();
    expect(document.querySelectorAll('article.v2-card-elevated').length).toBe(2);
    expect(screen.getByText('Mostrando 2 de 4')).toBeDefined();
  });

  it('ignores a stale pending pagination error after Actualizar refreshes the list', async () => {
    let rejectPendingPage;
    const pendingPagePromise = new Promise((_, reject) => {
      rejectPendingPage = reject;
    });

    ExamService.getErrorSummary
      .mockResolvedValueOnce({
        data: {
          ...mockSummary,
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: true,
        },
      })
      .mockReturnValueOnce(pendingPagePromise)
      .mockResolvedValueOnce({
        data: {
          ...mockSummary,
          totalFailedCount: 4,
          totalSpecialtiesCount: 2,
          hasMoreQuestions: true,
        },
      });

    renderPage();
    expect(await screen.findByText('Mostrando 2 de 4')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Cargar más/i }));
    fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }));

    expect(await screen.findByText('Mostrando 2 de 4')).toBeDefined();

    rejectPendingPage(new Error('Stale network failure'));
    await Promise.resolve();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cargar más/i }).disabled).toBe(false);
    });
    expect(screen.queryByText('No se pudieron cargar más preguntas. Intenta de nuevo.')).toBeNull();
  });
});
