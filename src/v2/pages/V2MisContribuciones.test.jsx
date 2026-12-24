import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2MisContribuciones from './V2MisContribuciones';
import UserService from '../../services/UserService';

vi.mock('../../services/UserService');

const mockContributions = {
    data: {
        contributions: [
            {
                id: 1,
                name: 'Infarto Agudo al Miocardio',
                description: 'Paciente masculino de 58 años con dolor torácico opresivo.',
                status: 'published',
                category_name: 'Medicina Interna',
                rejection_reason: null,
                created_at: '2026-03-01T00:00:00Z'
            },
            {
                id: 2,
                name: 'Cetoacidosis Diabética',
                description: 'Paciente pediátrico de 11 años con polidipsia y poliuria.',
                status: 'pending',
                category_name: 'Pediatría',
                rejection_reason: null,
                created_at: '2026-03-04T00:00:00Z'
            },
            {
                id: 3,
                name: 'Apendicitis Aguda',
                description: 'Paciente masculino de 24 años con dolor en fosa ilíaca derecha.',
                status: 'rejected',
                category_name: 'Cirugía General',
                rejection_reason: 'Falta especificar signos vitales y hallazgos de laboratorio.',
                created_at: '2026-02-28T00:00:00Z'
            }
        ],
        question_contributions: [
            {
                id: 101,
                question_text: '¿Cuál es el estudio de imagen inicial de elección?',
                clinical_case_id: 12,
                status: 'published',
                rejection_reason: null,
                created_at: '2026-03-02T00:00:00Z'
            },
            {
                id: 102,
                question_text: '¿Qué antibiótico está contraindicado en este paciente?',
                clinical_case_id: 15,
                status: 'rejected',
                rejection_reason: 'Falta sustentar la respuesta con guía de práctica clínica.',
                created_at: '2026-03-03T00:00:00Z'
            }
        ]
    }
};

describe('V2MisContribuciones Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        UserService.getContributions.mockResolvedValue(mockContributions);
    });

    it('renders header, new contribution button, tabs with counts, and contribution list', async () => {
        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        expect(screen.getByText('Mis Contribuciones')).toBeDefined();
        expect(screen.getByLabelText('Crear nueva contribución de caso clínico')).toBeDefined();

        await waitFor(() => {
            expect(screen.getByText('Infarto Agudo al Miocardio')).toBeDefined();
        });
        expect(screen.getByText('Cetoacidosis Diabética')).toBeDefined();
        expect(screen.getByText('Apendicitis Aguda')).toBeDefined();
        expect(screen.getByRole('tab', { name: 'Casos Clínicos (3)' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('tab', { name: 'Preguntas (2)' })).toHaveAttribute('aria-selected', 'false');
        expect(UserService.getContributions).toHaveBeenCalled();
    });

    it('shows the status returned by the backend and brief rejection preview on rejected cards', async () => {
        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Aprobado')).toBeDefined();
        });
        expect(screen.getByText('En Revisión')).toBeDefined();
        expect(screen.getByText('Rechazado')).toBeDefined();
        expect(screen.getByText(/Motivo: Falta especificar signos vitales y hallazgos de laboratorio\./i)).toBeDefined();
    });

    it('shows dedicated empty states when there are no cases or no questions', async () => {
        UserService.getContributions.mockResolvedValue({
            data: { contributions: [], question_contributions: [] }
        });

        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Aún no has contribuido casos clínicos/i)).toBeDefined();
        });

        fireEvent.click(screen.getByRole('tab', { name: 'Preguntas (0)' }));
        expect(screen.getByText(/Aún no has contribuido preguntas/i)).toBeDefined();
    });

    it('navigates to /contribuir when "Nueva Contribución" button is clicked', async () => {
        const history = createMemoryHistory();
        render(
            <Router history={history}>
                <V2MisContribuciones />
            </Router>
        );

        await waitFor(() => {
            expect(UserService.getContributions).toHaveBeenCalled();
        });

        const newBtn = screen.getByLabelText('Crear nueva contribución de caso clínico');
        fireEvent.click(newBtn);

        expect(history.location.pathname).toBe('/contribuir');
    });

    it('opens inline detail panel on click or Enter keypress without navigating to /contribuir?id=', async () => {
        const history = createMemoryHistory({ initialEntries: ['/mis-contribuciones'] });
        render(
            <Router history={history}>
                <V2MisContribuciones />
            </Router>
        );

        const approvedCard = await screen.findByLabelText(/Ver detalles de contribución: Infarto Agudo al Miocardio/i);
        expect(approvedCard).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(approvedCard);
        expect(history.location.pathname + history.location.search).toBe('/mis-contribuciones');
        expect(approvedCard).toHaveAttribute('aria-expanded', 'true');

        const detailPanel = screen.getByLabelText('Detalle de contribución');
        expect(within(detailPanel).getByText('Infarto Agudo al Miocardio')).toBeDefined();
        expect(within(detailPanel).getByText(/Paciente masculino de 58 años con dolor torácico opresivo/i)).toBeDefined();
        expect(within(detailPanel).queryByRole('button', { name: /Crear versión corregida/i })).toBeNull();
        expect(document.activeElement).toBe(detailPanel);

        const rejectedCard = screen.getByLabelText(/Ver detalles de contribución: Apendicitis Aguda/i);
        fireEvent.keyDown(rejectedCard, { key: 'Enter' });
        expect(history.location.pathname + history.location.search).toBe('/mis-contribuciones');
        expect(rejectedCard).toHaveAttribute('aria-expanded', 'true');
        expect(within(detailPanel).getByText('Motivo de rechazo')).toBeDefined();
        expect(within(detailPanel).getByText('Falta especificar signos vitales y hallazgos de laboratorio.')).toBeDefined();
        expect(within(detailPanel).getByRole('button', { name: /Crear versión corregida/i })).toBeDefined();
    });

    it('navigates to /contribuir with prefill state when clicking Crear versión corregida on a rejected case', async () => {
        const history = createMemoryHistory({ initialEntries: ['/mis-contribuciones'] });
        render(
            <Router history={history}>
                <V2MisContribuciones />
            </Router>
        );

        const rejectedCard = await screen.findByLabelText(/Ver detalles de contribución: Apendicitis Aguda/i);
        fireEvent.click(rejectedCard);

        const createCorrectedBtn = screen.getByRole('button', { name: /Crear versión corregida/i });
        fireEvent.click(createCorrectedBtn);

        expect(history.location.pathname).toBe('/contribuir');
        expect(history.location.state).toEqual({
            prefill: {
                description: 'Paciente masculino de 24 años con dolor en fosa ilíaca derecha.',
                categoryName: 'Cirugía General',
            },
        });
    });

    it('switches to Preguntas tab and displays question details and rejection reason inline', async () => {
        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        await screen.findByText('Apendicitis Aguda');

        const questionsTab = screen.getByRole('tab', { name: 'Preguntas (2)' });
        fireEvent.click(questionsTab);
        expect(questionsTab).toHaveAttribute('aria-selected', 'true');

        expect(screen.getByText('¿Cuál es el estudio de imagen inicial de elección?')).toBeDefined();
        const rejectedQuestionCard = screen.getByLabelText(/Ver detalles de contribución: ¿Qué antibiótico está contraindicado/i);
        expect(screen.getByText(/Motivo: Falta sustentar la respuesta con guía de práctica clínica\./i)).toBeDefined();

        fireEvent.click(rejectedQuestionCard);
        const detailPanel = screen.getByLabelText('Detalle de contribución');
        expect(within(detailPanel).getByText('Motivo de rechazo')).toBeDefined();
        expect(within(detailPanel).getByText('Falta sustentar la respuesta con guía de práctica clínica.')).toBeDefined();
        expect(within(detailPanel).queryByRole('button', { name: /Crear versión corregida/i })).toBeNull();
    });

    it('renders V2Spinner while loading contributions', () => {
        UserService.getContributions.mockReturnValue(new Promise(() => {}));

        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        expect(screen.getByRole('progressbar', { name: /Cargando tus contribuciones/i })).toBeDefined();
    });

    it('renders V2AlertBanner with Reintentar on API failure and recovers on retry', async () => {
        UserService.getContributions
            .mockRejectedValueOnce({ response: { status: 500 } })
            .mockResolvedValueOnce(mockContributions);

        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent(/servidor tuvo un problema/i);

        fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

        await waitFor(() => {
            expect(screen.getByText('Infarto Agudo al Miocardio')).toBeDefined();
        });
        expect(UserService.getContributions).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

