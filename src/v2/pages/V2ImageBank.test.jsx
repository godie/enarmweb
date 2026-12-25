import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2ImageBank from './V2ImageBank';
import ImageService from '../../services/ImageService';

vi.mock('../../services/ImageService');

const mockImages = [
  {
    id: 'img1',
    url: 'https://example.com/1.png',
    title: 'Radiografía Tórax - Neumonía',
    category: 'Radiología',
    tags: ['neumonia']
  },
  {
    id: 'img2',
    url: 'https://example.com/2.png',
    title: 'EKG - Infarto Miocardio',
    category: 'Cardiología',
    tags: ['ekg']
  },
  {
    id: 'img3',
    url: 'https://example.com/3.png',
    title: 'TC de Cráneo - Hemorragia',
    category: 'Neurología',
    tags: []
  }
];

describe('V2ImageBank', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ImageService.getImages.mockResolvedValue({
      data: { images: mockImages, pagination: { current: 1, total: 1 } }
    });
  });

  it('renders loading state initially', () => {
    ImageService.getImages.mockReturnValue(new Promise(() => {}));
    render(<V2ImageBank />);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders real images and dynamic categories from the API', async () => {
    render(<V2ImageBank />);

    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(screen.getByText('EKG - Infarto Miocardio')).toBeTruthy();
    expect(screen.getByText('TC de Cráneo - Hemorragia')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Radiología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cardiología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neurología' })).toBeTruthy();
    expect(screen.queryByText('Traumatología')).toBeNull();
    expect(ImageService.getImages).toHaveBeenCalledTimes(1);
  });

  it('filters images based on category selection', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    expect(screen.getByText('EKG - Infarto Miocardio')).toBeTruthy();
    expect(screen.queryByText('Radiografía Tórax - Neumonía')).toBeNull();
  });

  it('searches images by title and tags', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    const searchInput = screen.getByPlaceholderText('Ej. Neumonía, EKG...');
    fireEvent.change(searchInput, { target: { value: 'neumonia' } });
    expect(screen.getByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(screen.queryByText('EKG - Infarto Miocardio')).toBeNull();
  });

  it('shows no results message when search has no matches', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.change(screen.getByPlaceholderText('Ej. Neumonía, EKG...'), { target: { value: 'Inexistente' } });
    expect(screen.getByText('No se encontraron imágenes que coincidan con tu búsqueda')).toBeTruthy();
  });

  it('shows empty state when API returns no images', async () => {
    ImageService.getImages.mockResolvedValue({ data: { images: [], pagination: { current: 1, total: 0 } } });
    render(<V2ImageBank />);

    expect(await screen.findByText('No hay imágenes disponibles por el momento')).toBeTruthy();
  });

  it('shows error with Reintentar and retries without mocks', async () => {
    ImageService.getImages.mockRejectedValueOnce(new Error('Network error'));
    render(<V2ImageBank />);

    expect(await screen.findByText('No se pudieron cargar las imágenes.')).toBeTruthy();
    expect(screen.queryByText('Radiografía Tórax - Neumonía')).toBeNull();
    expect(document.querySelector('img[src*="placehold.co"]')).toBeNull();

    ImageService.getImages.mockResolvedValue({ data: { images: mockImages } });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledTimes(2);
  });

  it('renders neutral placeholder when image url is null', async () => {
    ImageService.getImages.mockResolvedValue({
      data: { images: [{ id: 'img9', url: null, title: 'Caso sin imagen', category: 'General', tags: [] }] }
    });
    render(<V2ImageBank />);

    expect(await screen.findByText('Caso sin imagen')).toBeTruthy();
    expect(screen.getByText('Imagen no disponible')).toBeTruthy();
    expect(screen.queryByAltText('Caso sin imagen')).toBeNull();
  });

  it('opens and closes image detail modal', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByLabelText('Cerrar detalle de imagen')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Cerrar detalle de imagen'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes detail modal with Escape key', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens source clinical case from detail modal when clinical_case_id is present', async () => {
    const history = createMemoryHistory({ initialEntries: ['/imagenes'] });
    ImageService.getImages.mockResolvedValue({
      data: {
        images: [
          { ...mockImages[0], clinical_case_id: 42 },
          mockImages[1],
        ],
        pagination: { current: 1, total: 1 },
      },
    });
    render(
      <Router history={history}>
        <V2ImageBank />
      </Router>
    );

    await screen.findByText('Radiografía Tórax - Neumonía');
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' }));
    const practiceBtn = screen.getByRole('button', { name: /Practicar caso/i });
    fireEvent.click(practiceBtn);

    expect(history.location.pathname).toBe('/caso/42');
  });

  it('omits Practicar caso button when clinical_case_id is absent', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' }));
    expect(screen.queryByRole('button', { name: /Practicar caso/i })).toBeNull();
  });

  it('loads additional pages when pagination.current < pagination.total', async () => {
    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[0]],
          pagination: { current: 1, total: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[1]],
          pagination: { current: 2, total: 2 },
        },
      });

    render(<V2ImageBank />);
    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledWith({ page: 1 });

    const loadMoreBtn = screen.getByRole('button', { name: /Cargar más/i });
    fireEvent.click(loadMoreBtn);

    expect(await screen.findByText('EKG - Infarto Miocardio')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledWith({ page: 2 });
    await waitFor(() => expect(screen.queryByRole('button', { name: /Cargar más/i })).toBeNull());
  });

  it('focuses the close button, traps Tab/Shift+Tab, locks body scroll, and restores focus to the card trigger on close', async () => {
    document.body.style.overflow = 'auto';
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    const trigger = screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    const closeIconBtn = screen.getByRole('button', { name: 'Cerrar detalle de imagen' });
    const closeFooterBtn = screen.getByRole('button', { name: 'Cerrar' });

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(closeIconBtn);
    expect(document.body.style.overflow).toBe('hidden');

    // Shift+Tab from first wraps to last button in lightbox
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeFooterBtn);

    // Tab from last wraps back to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeIconBtn);

    // Escape closes lightbox, restores scroll, and returns focus to triggering card button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
    expect(document.activeElement).toBe(trigger);

    document.body.style.overflow = '';
  });
});
