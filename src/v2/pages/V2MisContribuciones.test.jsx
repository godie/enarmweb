import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router';
import V2MisContribuciones from './V2MisContribuciones';
import UserService from '../../services/UserService';

vi.mock('../../services/UserService');

const mockContributions = {
    data: {
        contributions: [
            { id: 1, name: 'Infarto Agudo al Miocardio', status: 'published', category_name: 'Medicina Interna', created_at: '2026-03-01T00:00:00Z' },
            { id: 2, name: 'Cetoacidosis Diabética', status: 'pending', category_name: 'Pediatría', created_at: '2026-03-04T00:00:00Z' },
            { id: 3, name: 'Apendicitis Aguda', status: 'rejected', category_name: 'Cirugía General', created_at: '2026-02-28T00:00:00Z' }
        ]
    }
};

describe('V2MisContribuciones Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        UserService.getContributions.mockResolvedValue(mockContributions);
    });

    it('renders header, new contribution button and contribution list', async () => {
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
        expect(UserService.getContributions).toHaveBeenCalled();
    });

    it('shows the status returned by the backend', async () => {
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
    });

    it('shows the empty state when there are no contributions', async () => {
        UserService.getContributions.mockResolvedValue({ data: { contributions: [] } });

        render(
            <MemoryRouter>
                <V2MisContribuciones />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/Aún no has contribuido casos clínicos/i)).toBeDefined();
        });
    });

    it('navigates to /contribuir when "Nueva Contribución" button is clicked', async () => {
        const router = createMemoryRouter([
            { path: '/', element: <V2MisContribuciones /> },
            { path: '/contribuir', element: <div>Contribuir</div> },
        ]);
        render(<RouterProvider router={router} />);

        // Espera a que termine el fetch para no dejar errores sin resolver.
        await waitFor(() => {
            expect(UserService.getContributions).toHaveBeenCalled();
        });

        const newBtn = screen.getByLabelText('Crear nueva contribución de caso clínico');
        fireEvent.click(newBtn);

        await waitFor(() => {
            expect(router.state.location.pathname).toBe('/contribuir');
        });
    });

    it('navigates to case contribution details on card click or Enter keypress', async () => {
        const router = createMemoryRouter([
            { path: '/', element: <V2MisContribuciones /> },
            { path: '/contribuir', element: <div>Contribuir</div> },
        ]);
        render(<RouterProvider router={router} />);

        const card = await screen.findByLabelText(/Ver detalles de contribución: Infarto Agudo al Miocardio/i);
        expect(card).toBeDefined();

        fireEvent.click(card);
        await waitFor(() => {
            expect(router.state.location.pathname + router.state.location.search).toBe('/contribuir?id=1');
        });

        await act(async () => {
            await router.navigate('/');
        });
        const cardAgain = await screen.findByLabelText(/Ver detalles de contribución: Infarto Agudo al Miocardio/i);
        fireEvent.keyDown(cardAgain, { key: 'Enter' });
        await waitFor(() => {
            expect(router.state.location.pathname + router.state.location.search).toBe('/contribuir?id=1');
        });
    });
});
