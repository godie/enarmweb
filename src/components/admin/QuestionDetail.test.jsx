import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import QuestionDetail from './QuestionDetail';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService');
vi.mock('../../modules/EnarmUtil', () => ({
  default: {
    getCategories: () => JSON.stringify([{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }]),
    setCategories: vi.fn(),
  },
}));
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const renderEdit = () => render(
  <MemoryRouter initialEntries={['/admin/questions/9/edit']}>
    <Route path="/admin/questions/:id/edit">
      <QuestionDetail mode="edit" />
    </Route>
  </MemoryRouter>
);

describe('QuestionDetail effective specialty', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
  });

  it('shows inherited specialty as read-only for clinical case questions', async () => {
    ExamService.getQuestion.mockResolvedValue({
      data: {
        id: 9,
        text: '¿Pregunta de caso?',
        category_id: null,
        clinical_case_id: 55,
        clinical_case: { id: 55, name: 'Caso E2E', category_id: 1 },
        answers: [{ id: 1, text: 'A', is_correct: true }, { id: 2, text: 'B', is_correct: false }],
      },
    });
    renderEdit();

    const inherited = await screen.findByDisplayValue('Heredada del caso Caso E2E');
    expect(inherited.disabled).toBe(true);
    expect(screen.getByText('Especialidad del caso: Urgencias')).toBeTruthy();
    expect(screen.queryByLabelText('Especialidad (si no tiene caso clínico)')).toBeNull();
  });

  it('allows editing specialty for standalone questions', async () => {
    ExamService.getQuestion.mockResolvedValue({
      data: {
        id: 10,
        text: '¿Pregunta suelta?',
        category_id: 2,
        clinical_case_id: null,
        answers: [{ id: 3, text: 'A', is_correct: true }, { id: 4, text: 'B', is_correct: false }],
      },
    });
    const { container } = renderEdit();

    await waitFor(() => expect(screen.getByText('Editar Pregunta #10')).toBeTruthy());
    const select = container.querySelector('#question-category-edit');
    expect(select).toBeTruthy();
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('2');
    expect(screen.queryByDisplayValue(/Heredada del caso/)).toBeNull();
  });
});
