import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Contribuir from './V2Contribuir';
import V2FeedbackProvider from '../components/V2FeedbackProvider';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
    saveCaso: vi.fn(),
  }
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
];

const fillForm = () => {
  fireEvent.change(screen.getByLabelText(/Descripción detallada/i), { target: { value: 'Caso de prueba E2E' } });
  fireEvent.change(screen.getByLabelText(/Pregunta diagnóstica\/terapéutica/i), { target: { value: '¿Diagnóstico?' } });
  fireEvent.change(screen.getByPlaceholderText('Opción A'), { target: { value: 'Opción 1' } });
  fireEvent.change(screen.getByPlaceholderText('Opción B'), { target: { value: 'Opción 2' } });
  fireEvent.change(screen.getByPlaceholderText('Opción C'), { target: { value: 'Opción 3' } });
  fireEvent.change(screen.getByPlaceholderText('Opción D'), { target: { value: 'Opción 4' } });
  fireEvent.change(screen.getByLabelText(/Justificación académica/i), { target: { value: 'Explicación médica' } });
};

describe('V2Contribuir Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    ExamService.saveCaso.mockResolvedValue({ status: 201, data: { id: 99 } });
  });

  it('renders title, section headers, category select and form inputs', async () => {
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /Contribuir Caso Clínico/i })).toBeTruthy();
    expect(await screen.findByLabelText(/Especialidad \/ Categoría/i)).toBeTruthy();
    expect(screen.getByLabelText(/Descripción detallada/i)).toBeTruthy();
    expect(screen.getByLabelText(/Pregunta diagnóstica\/terapéutica/i)).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción A')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción B')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción C')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción D')).toBeTruthy();
    expect(screen.getByLabelText(/Justificación académica/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Enviar para Revisión/i })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Urgencias' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Pediatria' })).toBeTruthy();
  });

  it('allows user to select radio options and type into inputs', async () => {
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);

    const radioB = screen.getByLabelText(/Marcar Opción B como correcta/i);
    expect(radioB.checked).toBe(false);
    fireEvent.click(radioB);
    expect(radioB.checked).toBe(true);

    const casoInput = screen.getByLabelText(/Descripción detallada/i);
    fireEvent.change(casoInput, { target: { value: 'Paciente femenino de 30 años...' } });
    expect(casoInput.value).toBe('Paciente femenino de 30 años...');
  });

  it('submits a real POST /clinical_cases payload and shows success', async () => {
    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fireEvent.click(screen.getByLabelText(/Marcar Opción B como correcta/i));
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));
    expect(screen.getByText(/Enviando.../i)).toBeTruthy();

    await waitFor(() => {
      expect(ExamService.saveCaso).toHaveBeenCalledWith({
        name: 'Caso clínico: Caso de prueba E2E',
        description: 'Caso de prueba E2E',
        category_id: 1,
        questions_attributes: [
          {
            text: '¿Diagnóstico?',
            answers_attributes: [
              { text: 'Opción 1', is_correct: false, description: '' },
              { text: 'Opción 2', is_correct: true, description: 'Explicación médica' },
              { text: 'Opción 3', is_correct: false, description: '' },
              { text: 'Opción 4', is_correct: false, description: '' },
            ],
          },
        ],
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      '¡Aporte enviado! Tu caso clínico fue enviado a revisión con éxito.'
    );
  });

  it('shows error with Reintentar when save fails and retries', async () => {
    ExamService.saveCaso.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'Raw server error' } },
    });
    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/servidor tuvo un problema/i);
    expect(screen.queryByText('Raw server error')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(2));
  });

  it('shows neutral empty state when no specialties are available', async () => {
    ExamService.loadCategories.mockResolvedValueOnce({ data: [] });
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(await screen.findByText('No hay especialidades disponibles en este momento.')).toBeTruthy();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
  });

  it('shows categories error with Reintentar and retries loading', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network'));
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByLabelText(/Especialidad \/ Categoría/i)).toBeTruthy();
  });

  it('prefills clinical scenario description and matching specialty from navigation state', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/contribuir',
            state: {
              prefill: {
                description: 'Paciente pediátrico con fiebre y exantema.',
                categoryName: 'Pediatría',
              },
            },
          },
        ]}
      >
        <V2Contribuir />
      </MemoryRouter>
    );

    const select = await screen.findByLabelText(/Especialidad \/ Categoría/i);
    expect(select.value).toBe('2');
    expect(screen.getByLabelText(/Descripción detallada/i).value).toBe(
      'Paciente pediátrico con fiebre y exantema.'
    );
  });

  it('shows a dismissible notice when visiting /contribuir?id= directly', async () => {
    render(
      <MemoryRouter initialEntries={['/contribuir?id=42']}>
        <V2Contribuir />
      </MemoryRouter>
    );

    await screen.findByLabelText(/Especialidad \/ Categoría/i);

    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(/No es posible editar una contribución existente desde este enlace/i);

    fireEvent.click(screen.getByRole('button', { name: /Cerrar mensaje/i }));
    expect(screen.queryByText(/No es posible editar una contribución existente desde este enlace/i)).toBeNull();
  });
});

