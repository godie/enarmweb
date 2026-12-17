import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminExamenForm from './V2AdminExamenForm';
import ExamService from '../../services/ExamService';

const mockPush = vi.fn();
let mockParams = {};
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({ push: mockPush }),
    useParams: () => mockParams,
  };
});

vi.mock('../../services/ExamService');

const q1 = { id: 101, text: '¿Trauma grave?', category_id: 1, clinical_case: null };
const q2 = { id: 102, text: '¿Otra pregunta?', category_id: 2, clinical_case: { id: 1, name: 'Caso E2E' } };

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminExamenForm />
  </MemoryRouter>
);

describe('V2AdminExamenForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getAllQuestions.mockImplementation(async (params = {}) => {
      if (params.q) {
        if (String(params.q).toLowerCase().includes('trauma')) {
          return { data: { current_page: 1, per_page: 10, total_entries: 1, questions: [q1] } };
        }
        return { data: { current_page: 1, per_page: 10, total_entries: 0, questions: [] } };
      }
      return { data: { current_page: 1, per_page: 10, total_entries: 2, questions: [q1, q2] } };
    });
    ExamService.getClinicalCases.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 55, name: 'Caso E2E', category_id: 1 }] },
    });
    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 55,
        name: 'Caso E2E',
        category_id: 1,
        questions: [
          { id: 201, text: 'Pregunta de caso 1' },
          { id: 202, text: 'Pregunta de caso 2' },
        ],
      },
    });
    ExamService.getExam.mockResolvedValue({
      data: {
        id: 5,
        name: 'Examen viejo',
        description: 'Desc vieja',
        category_id: 2,
        active: false,
        passing_score: 60,
        time_limit: 45,
        exam_questions: [
          { id: 11, question_id: 101, points: 2, position: 2, question: { id: 101, text: '¿Trauma grave?' } },
          { id: 12, question_id: 102, points: 1, position: 1, question: { id: 102, text: '¿Otra pregunta?' } },
        ],
      },
    });
    ExamService.saveExam.mockResolvedValue({ data: { id: 9 } });
  });

  it('creates an exam adding questions by search and by case, with points/order and new fields', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Nuevo Examen' })).toBeTruthy();
    await screen.findByText('¿Trauma grave?');

    fireEvent.change(screen.getByLabelText('Nombre del Examen *'), { target: { value: 'Examen E2E nuevo' } });
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Desc E2E' } });
    fireEvent.change(screen.getByLabelText('Puntuación mínima'), { target: { value: '70' } });
    fireEvent.change(screen.getByLabelText('Tiempo límite (min)'), { target: { value: '30' } });
    fireEvent.click(screen.getByLabelText('Activo'));

    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'trauma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));
    await waitFor(() => expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 1, per_page: 10, q: 'trauma' }));
    await screen.findByText('¿Trauma grave?');
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    expect(await screen.findByText('Preguntas seleccionadas (1)')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Puntos de pregunta 1'), { target: { value: '2.5' } });

    expect(await screen.findByText('Caso E2E')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar sus preguntas' }));
    expect(await screen.findByText('Preguntas seleccionadas (3)')).toBeTruthy();
    expect(screen.getByText('Se agregaron 2 pregunta(s) del caso.')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Quitar pregunta 3'));
    expect(await screen.findByText('Preguntas seleccionadas (2)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Crear Examen' }));
    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith({
        name: 'Examen E2E nuevo',
        description: 'Desc E2E',
        category_id: 1,
        active: false,
        passing_score: 70,
        time_limit: 30,
        exam_questions_attributes: [
          { question_id: 101, points: 2.5, position: 1 },
          { question_id: 201, points: 1, position: 2 },
        ],
      });
    });
    expect(mockPush).toHaveBeenCalledWith('/admin/examenes');
  });

  it('loads existing exam data and sends _destroy for removed exam questions on update', async () => {
    mockParams = { identificador: '5' };
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar Examen' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Nombre del Examen *').value).toBe('Examen viejo'));
    expect(screen.getByLabelText('Descripción').value).toBe('Desc vieja');
    expect(screen.getByLabelText('Categoría/Especialidad *').value).toBe('2');
    expect(screen.getByLabelText('Activo').checked).toBe(false);
    expect(screen.getByLabelText('Puntuación mínima').value).toBe('60');
    expect(screen.getByLabelText('Tiempo límite (min)').value).toBe('45');
    expect(screen.getByLabelText('Puntos de pregunta 1').value).toBe('1');
    expect(screen.getByLabelText('Puntos de pregunta 2').value).toBe('2');

    fireEvent.click(screen.getByLabelText('Quitar pregunta 1'));
    await waitFor(() => expect(screen.getByText('Preguntas seleccionadas (1)')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar Examen' }));

    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith({
        id: 5,
        name: 'Examen viejo',
        description: 'Desc vieja',
        category_id: 2,
        active: false,
        passing_score: 60,
        time_limit: 45,
        exam_questions_attributes: [
          { id: 11, question_id: 101, points: 2, position: 1 },
          { id: 12, _destroy: true },
        ],
      });
    });
    expect(mockPush).toHaveBeenCalledWith('/admin/examenes');
  });

  it('falls back to local filtering when API ignores ?q', async () => {
    const mixed = [
      { id: 1, text: 'Otra cosa', category_id: 1 },
      { id: 2, text: 'Trauma grave', category_id: 1 },
    ];
    const page2 = [
      { id: 3, text: 'Trauma leve', category_id: 1 },
      { id: 4, text: 'Cardio', category_id: 1 },
    ];
    ExamService.getAllQuestions.mockImplementation(async (params = {}) => {
      if (params.q) return { data: { current_page: 1, per_page: 2, total_entries: 4, questions: mixed } };
      if (params.page === 2) return { data: { current_page: 2, per_page: 2, total_entries: 4, questions: page2 } };
      return { data: { current_page: 1, per_page: 2, total_entries: 4, questions: mixed } };
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo Examen' });
    await screen.findByText('Otra cosa');

    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'trauma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));

    expect(await screen.findByText('Trauma grave')).toBeTruthy();
    expect(screen.getByText('Trauma leve')).toBeTruthy();
    expect(screen.queryByText('Otra cosa')).toBeNull();
    expect(screen.queryByText('Cardio')).toBeNull();
    expect(screen.getByText('Página 1 de 1 · 2 preguntas')).toBeTruthy();
  });

  it('moves selected questions up/down', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo Examen' });
    await screen.findByText('¿Trauma grave?');
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Agregar' })).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Preguntas seleccionadas (2)')).toBeTruthy();
    expect(screen.getByLabelText('Puntos de pregunta 1').value).toBe('1');
    fireEvent.change(screen.getByLabelText('Nombre del Examen *'), { target: { value: 'Examen orden' } });
    fireEvent.click(screen.getByLabelText('Bajar pregunta 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear Examen' }));
    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith(expect.objectContaining({
        exam_questions_attributes: [
          { question_id: 102, points: 1, position: 1 },
          { question_id: 101, points: 1, position: 2 },
        ],
      }));
    });
  });
});
