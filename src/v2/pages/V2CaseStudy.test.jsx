import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2CaseStudy from './V2CaseStudy';
import ExamService from '../../services/ExamService';

const mockGoBack = vi.fn();
const mockPush = vi.fn();
let mockHistoryIndex = 1;

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      get index() { return mockHistoryIndex; },
      goBack: mockGoBack,
      push: mockPush
    }),
    useParams: () => ({ id: '1' })
  };
});

vi.mock('../../services/ExamService');

const mockCase = {
  id: 1,
  category_id: 1,
  name: 'Caso de Trauma Básico',
  description: 'Paciente llega a urgencias después de un accidente de tráfico.',
  tags: null,
  questions: [
    {
      id: 1,
      text: '¿Cuál es la conducta inicial?',
      answers: [
        { id: 1, text: 'Respuesta 1', description: '', is_correct: false },
        { id: 2, text: 'Respuesta 4', description: 'Por qué es la última', is_correct: true }
      ]
    }
  ]
};

describe('V2CaseStudy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistoryIndex = 1;
    ExamService.getCaso.mockResolvedValue({ data: mockCase });
  });

  it('renders loading state initially', () => {
    ExamService.getCaso.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders real case details from API', async () => {
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Caso de Trauma Básico' })).toBeTruthy();
    expect(ExamService.getCaso).toHaveBeenCalledWith('1');
    expect(screen.getByText('Paciente llega a urgencias después de un accidente de tráfico.')).toBeTruthy();
    expect(screen.getByText('Revisión de Preguntas')).toBeTruthy();
    expect(screen.getByText('¿Cuál es la conducta inicial?')).toBeTruthy();
    expect(screen.getByText('Respuesta 1')).toBeTruthy();
    expect(screen.getByText('Respuesta 4')).toBeTruthy();
    expect(screen.getByText('Respuesta correcta')).toBeTruthy();
    expect(screen.getByText('Por qué es la última')).toBeTruthy();
    expect(screen.queryByText(/Lactante con Dificultad Respiratoria/)).toBeNull();
    expect(screen.queryByText('50%')).toBeNull();
  });

  it('shows empty states for missing description/questions/answers', async () => {
    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 2,
        name: 'Caso vacío',
        description: '',
        questions: [{ id: 9, text: 'Pregunta sin respuestas', answers: [] }]
      }
    });
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    expect(await screen.findByText('Caso vacío')).toBeTruthy();
    expect(screen.getByText('Sin descripción disponible.')).toBeTruthy();
    expect(screen.getByText('Sin respuestas registradas.')).toBeTruthy();
  });

  it('shows no questions state when case has none', async () => {
    ExamService.getCaso.mockResolvedValue({ data: { id: 3, name: 'Caso sin preguntas', description: 'Desc', questions: [] } });
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    expect(await screen.findByText('Este caso aún no tiene preguntas.')).toBeTruthy();
  });

  it('shows error with Reintentar and retries without mocks', async () => {
    ExamService.getCaso.mockRejectedValueOnce({ response: { status: 404 } });
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el caso clínico.')).toBeTruthy();
    expect(screen.queryByText(/Lactante con Dificultad Respiratoria/)).toBeNull();

    ExamService.getCaso.mockResolvedValue({ data: mockCase });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Caso de Trauma Básico')).toBeTruthy();
    expect(ExamService.getCaso).toHaveBeenCalledTimes(2);
  });

  it('does not render placeholder bookmark card or Próximamente copy', async () => {
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    await screen.findByText('Caso de Trauma Básico');
    expect(screen.queryByText(/Guardar para repaso/i)).toBeNull();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Guardar para repaso/i })).toBeNull();
  });

  it('navigates back when in-app history exists and falls back to /practica on deep link', async () => {
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    await screen.findByRole('button', { name: 'Volver a práctica' });
    expect(screen.queryByText('Siguiente Caso')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockPush).toHaveBeenCalledWith('/practica');

    fireEvent.click(screen.getByRole('button', { name: 'Volver a práctica' }));
    expect(mockPush).toHaveBeenCalledWith('/practica');
  });

  it('shows neutral answers and a reveal note when solution fields are omitted for players', async () => {
    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 4,
        name: 'Caso protegido',
        description: 'Descripción pública.',
        questions: [
          {
            id: 10,
            text: '¿Pregunta sin solución?',
            answers: [
              { id: 101, text: 'Opción A' },
              { id: 102, text: 'Opción B' },
            ],
          },
        ],
      },
    });
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    expect(await screen.findByText('Caso protegido')).toBeTruthy();
    expect(screen.getByText('Opción A')).toBeTruthy();
    expect(screen.getByText('Opción B')).toBeTruthy();
    expect(screen.queryByText('Respuesta correcta')).toBeNull();
    expect(screen.queryByText('EXPLICACIÓN')).toBeNull();
    expect(screen.getByText(/se revelan después de responder cada pregunta/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Editar caso/i })).toBeNull();
  });

  it('uses /admin/casos/1 fallback and shows Editar caso link when adminMode is enabled', async () => {
    render(
      <MemoryRouter>
        <V2CaseStudy adminMode />
      </MemoryRouter>
    );

    const editLink = await screen.findByRole('link', { name: /Editar caso/i });
    expect(editLink.getAttribute('href')).toBe('/admin/edit/caso/1');
    expect(screen.queryByRole('button', { name: 'Volver a práctica' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Practicar este caso/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Aportar pregunta/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');

    fireEvent.click(screen.getByRole('button', { name: 'Volver a casos' }));
    expect(mockPush).toHaveBeenLastCalledWith('/admin/casos/1');
  });

  it('renders Aportar pregunta shortcut button linking to /contribuir in question mode', async () => {
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    const contributeBtn = await screen.findByRole('button', { name: /Aportar pregunta/i });
    fireEvent.click(contributeBtn);

    expect(mockPush).toHaveBeenCalledWith(
      '/contribuir?mode=question&caseId=1',
      {
        prefill: {
          mode: 'question',
          clinicalCaseId: 1,
          clinicalCaseName: 'Caso de Trauma Básico',
          clinicalCaseDescription: 'Paciente llega a urgencias después de un accidente de tráfico.',
        },
      }
    );
  });

  it('displays clinical image with zoom lightbox and routes to /caso/:id from Practicar este caso', async () => {
    ExamService.getCaso.mockResolvedValue({
      data: {
        ...mockCase,
        image_url: 'https://api.example.com/rails/active_storage/blobs/trauma-rx.png',
      },
    });
    render(
      <MemoryRouter>
        <V2CaseStudy />
      </MemoryRouter>
    );

    const img = await screen.findByRole('img', { name: 'Imagen clínica: Caso de Trauma Básico' });
    expect(img).toHaveAttribute('src', 'https://api.example.com/rails/active_storage/blobs/trauma-rx.png');

    fireEvent.click(screen.getByRole('button', { name: /Ampliar imagen/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    const practiceBtn = screen.getByRole('button', { name: /Practicar este caso/i });
    expect(practiceBtn.className).toContain('v2-btn-filled');
    fireEvent.click(practiceBtn);
    expect(mockPush).toHaveBeenCalledWith('/caso/1');

    const backToPracticeBtn = screen.getByRole('button', { name: 'Volver a práctica' });
    expect(backToPracticeBtn.className).toContain('v2-btn-tonal');
  });
});
