import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Examen from '../pages/V2Examen';
import ExamService from '../../services/ExamService';

// Mock services
vi.mock('../../services/ExamService', () => ({
  default: {
    getCaso: vi.fn(),
    loadRandomCaso: vi.fn(),
    sendAnswers: vi.fn()
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(() => ({ name: 'García', id: 1 }))
  }
}));

const mockCaso = {
  id: 1,
  name: 'Caso Clínico #100',
  description: 'Paciente masculino de 50 años con dolor torácico.',
  questions: [
    {
      id: 11,
      text: '¿Cuál es el primer paso?',
      answers: [
        { id: 101, text: 'ECG', is_correct: true, description: 'El ECG es fundamental en el dolor torácico.' },
        { id: 102, text: 'Radiografía', is_correct: false, description: '' }
      ]
    }
  ]
};

describe('V2Examen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.getCaso.mockResolvedValue({ data: mockCaso });
    ExamService.sendAnswers.mockResolvedValue({ data: { success: true } });
  });

  it('renders loading state initially', () => {
    ExamService.getCaso.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    expect(screen.getByText('Cargando caso...')).toBeDefined();
  });

  it('renders case text after loading', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Use findBy for robust async handling
    const caseHeader = await screen.findByText('Caso Clínico #100');
    expect(caseHeader).toBeDefined();
  });

  it('displays question text', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const questionText = await screen.findByText('¿Cuál es el primer paso?');
    expect(questionText).toBeDefined();
  });

  it('displays answer options', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Find both answer options
    const ecgOption = await screen.findByText('ECG');
    const xrayOption = await screen.findByText('Radiografía');
    expect(ecgOption).toBeDefined();
    expect(xrayOption).toBeDefined();
  });

  it('allows selecting an answer', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for the case to load
    await screen.findByText('ECG');
    
    // Click on the ECG option (Option A) - aria-label uses lowercase
    const ecgButton = await screen.findByRole('button', { name: /Opción A/i });
    fireEvent.click(ecgButton);
    
    // Confirm button should be enabled after selection - aria-label is 'Confirmar respuesta'
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    expect(confirmBtn).not.toBeDisabled();
  });

  it('allows selecting an answer using keyboard shortcut', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Simulate pressing '1'
    fireEvent.keyDown(window, { key: '1' });

    // Confirm button should be enabled
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());
  });

  it('allows selecting an answer using alpha keyboard shortcut', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Simulate pressing 'a'
    fireEvent.keyDown(window, { key: 'a' });

    // Confirm button should be enabled
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());
  });

  it('allows submitting an answer using Enter key', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Select answer
    fireEvent.keyDown(window, { key: '1' });

    // Wait for the selection to be committed: the Enter handler reads
    // selectedAnswers from state, which React updates asynchronously.
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());

    // Simulate pressing 'Enter'
    fireEvent.keyDown(window, { key: 'Enter' });

    // Check feedback appears
    await waitFor(() => {
      expect(screen.getByText('+50 XP')).toBeDefined();
    });
  });

  it('shows feedback after submitting answer', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for the case to load
    await screen.findByText('ECG');
    
    // Select answer
    const ecgButton = await screen.findByRole('button', { name: /Opción A/i });
    fireEvent.click(ecgButton);
    
    // Submit - use lowercase in aria-label
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    fireEvent.click(confirmBtn);
    
    // Check feedback appears - XP indicator should show
    await waitFor(() => {
      expect(screen.getByText('+50 XP')).toBeDefined();
    });
    
    // Medical pearl should also appear
    const pearl = await screen.findByText('Perla Médica');
    expect(pearl).toBeDefined();
  });

  it('displays timer that starts at 00:00', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for timer to appear - it starts at 00:00
    const timer = await screen.findByText('00:00');
    expect(timer).toBeDefined();
  });

  it('displays exit button', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const exitBtn = await screen.findByRole('button', { name: /Salir/ });
    expect(exitBtn).toBeDefined();
  });

  it('shows error state on API failure without demo case fallback', async () => {
    ExamService.getCaso.mockRejectedValueOnce(new Error('API Error'));

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el caso')).toBeDefined();
    expect(screen.queryByText('Caso Clínico #124')).toBeNull();
    expect(screen.queryByText('Modo de demostración')).toBeNull();
  });

  it('sends user_answers with question_id and answer_id', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    await waitFor(() => {
      expect(ExamService.sendAnswers).toHaveBeenCalledWith({
        user_answers: [{ question_id: 11, answer_id: 101 }],
      });
    });
  });

  it('shows Próximamente when the answer has no pearl description', async () => {
    ExamService.getCaso.mockResolvedValueOnce({
      data: {
        ...mockCaso,
        questions: [
          {
            ...mockCaso.questions[0],
            answers: [
              { id: 101, text: 'ECG', is_correct: true, description: '' },
              { id: 102, text: 'Radiografía', is_correct: false, description: '' },
            ],
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    await waitFor(() => {
      expect(screen.getByText('Perla Médica')).toBeDefined();
      expect(screen.getByText('Próximamente')).toBeDefined();
    });
  });

  it('shows session active indicator', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const sessionIndicator = await screen.findByText('Sesión Activa');
    expect(sessionIndicator).toBeDefined();
  });

  it('displays progress indicator', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Progress indicator shows 1/1 for single question case
    await waitFor(() => {
      expect(screen.getByText('1/1')).toBeDefined();
    });
  });

  it('allows copying medical pearl to clipboard', async () => {
    // Mock clipboard
    const mockClipboard = {
      writeText: vi.fn().mockResolvedValue()
    };
    global.navigator.clipboard = mockClipboard;

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    // Wait for case to load and answer it to show feedback (where pearl is)
    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    // Find and click copy pearl button
    const copyBtn = await screen.findByRole('button', { name: /Copiar perla médica/i });
    fireEvent.click(copyBtn);

    expect(mockClipboard.writeText).toHaveBeenCalledWith(mockCaso.questions[0].answers[0].description);
  });
});