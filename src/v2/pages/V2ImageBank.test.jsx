import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2ImageBank from './V2ImageBank';
import ImageService from '../../services/ImageService';

vi.mock('../../services/ImageService');

const mockCategories = ['Cardiología', 'Dermatología', 'Neurología', 'Radiología'];

const mockImages = [
  {
    id: 'img1',
    url: 'https://example.com/1.png',
    title: 'Radiografía Tórax - Neumonía',
    category: 'Radiología',
    tags: ['neumonia'],
  },
  {
    id: 'img2',
    url: 'https://example.com/2.png',
    title: 'EKG - Infarto Miocardio',
    category: 'Cardiología',
    tags: ['ekg'],
  },
  {
    id: 'img3',
    url: 'https://example.com/3.png',
    title: 'TC de Cráneo - Hemorragia',
    category: 'Neurología',
    tags: [],
  },
];

describe('V2ImageBank', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ImageService.getImages.mockResolvedValue({
      data: {
        images: mockImages,
        categories: mockCategories,
        pagination: { current: 1, total: 1, total_count: mockImages.length },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders loading state initially', () => {
    ImageService.getImages.mockReturnValue(new Promise(() => {}));
    render(<V2ImageBank />);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders images and full server-returned specialty categories including page 2+ categories', async () => {
    render(<V2ImageBank />);

    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(screen.getByText('EKG - Infarto Miocardio')).toBeTruthy();
    expect(screen.getByText('TC de Cráneo - Hemorragia')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Todas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cardiología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dermatología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neurología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Radiología' })).toBeTruthy();
    expect(screen.queryByText('Traumatología')).toBeNull();
    expect(screen.getByText('Mostrando 3 de 3 imágenes')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledTimes(1);
    expect(ImageService.getImages).toHaveBeenCalledWith({ page: 1 });
  });

  it('requests server-side category filtering and preserves full category chips', async () => {
    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[1]],
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      });

    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));

    await waitFor(() => {
      expect(ImageService.getImages).toHaveBeenLastCalledWith({ page: 1, category: 'Cardiología' });
    });
    expect(await screen.findByText('EKG - Infarto Miocardio')).toBeTruthy();
    expect(screen.queryByText('Radiografía Tórax - Neumonía')).toBeNull();
    expect(screen.getByRole('button', { name: 'Dermatología' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Radiología' })).toBeTruthy();
    expect(screen.getByText('Mostrando 1 de 1 imagen')).toBeTruthy();
  });

  it('debounces search input by 300ms and sends search query to the server', async () => {
    vi.useFakeTimers();

    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[0]],
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      });

    render(<V2ImageBank />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledTimes(1);

    const searchInput = screen.getByPlaceholderText('Ej. Neumonía, EKG...');
    fireEvent.change(searchInput, { target: { value: 'neumonia' } });

    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(ImageService.getImages).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(50);
      await Promise.resolve();
    });

    expect(ImageService.getImages).toHaveBeenCalledTimes(2);
    expect(ImageService.getImages).toHaveBeenLastCalledWith({ page: 1, search: 'neumonia' });
    expect(screen.getByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(screen.queryByText('EKG - Infarto Miocardio')).toBeNull();
  });

  it('shows filtered empty state with Limpiar filtros and resets query on click', async () => {
    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [],
          categories: mockCategories,
          pagination: { current: 1, total: 0, total_count: 0 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      });

    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Dermatología' }));

    expect(await screen.findByText('No se encontraron imágenes que coincidan con tu búsqueda')).toBeTruthy();
    const clearBtn = screen.getByRole('button', { name: 'Limpiar filtros' });
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(ImageService.getImages).toHaveBeenLastCalledWith({ page: 1 });
    });
    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
  });

  it('shows empty state when API returns no images without active filters', async () => {
    ImageService.getImages.mockResolvedValue({
      data: { images: [], categories: [], pagination: { current: 1, total: 0, total_count: 0 } },
    });
    render(<V2ImageBank />);

    expect(await screen.findByText('No hay imágenes disponibles por el momento')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
  });

  it('ignores stale async responses when a newer request resolves first', async () => {
    let resolveSlow;
    const slowPromise = new Promise((resolve) => {
      resolveSlow = resolve;
    });

    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      })
      .mockReturnValueOnce(slowPromise)
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[2]],
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      });

    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    fireEvent.click(screen.getByRole('button', { name: 'Neurología' }));

    expect(await screen.findByText('TC de Cráneo - Hemorragia')).toBeTruthy();

    await act(async () => {
      resolveSlow({
        data: {
          images: [mockImages[1]],
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      });
      await Promise.resolve();
    });

    expect(screen.getByText('TC de Cráneo - Hemorragia')).toBeTruthy();
    expect(screen.queryByText('EKG - Infarto Miocardio')).toBeNull();
  });

  it('shows error with Reintentar and retries without mocks', async () => {
    ImageService.getImages.mockRejectedValueOnce(new Error('Network error'));
    render(<V2ImageBank />);

    expect(await screen.findByText('No se pudieron cargar las imágenes.')).toBeTruthy();
    expect(screen.queryByText('Radiografía Tórax - Neumonía')).toBeNull();
    expect(document.querySelector('img[src*="placehold.co"]')).toBeNull();

    ImageService.getImages.mockResolvedValue({
      data: { images: mockImages, categories: mockCategories, pagination: { current: 1, total: 1, total_count: 3 } },
    });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Radiografía Tórax - Neumonía')).toBeTruthy();
    expect(ImageService.getImages).toHaveBeenCalledTimes(2);
  });

  it('renders neutral placeholder without retry when image url is null', async () => {
    ImageService.getImages.mockResolvedValue({
      data: {
        images: [{ id: 'img9', url: null, title: 'Caso sin imagen', category: 'General', tags: [] }],
        categories: ['General'],
        pagination: { current: 1, total: 1, total_count: 1 },
      },
    });
    render(<V2ImageBank />);

    expect(await screen.findByText('Caso sin imagen')).toBeTruthy();
    expect(screen.getByText('Imagen no disponible')).toBeTruthy();
    expect(screen.queryByAltText('Caso sin imagen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('falls back to Imagen no disponible with Reintentar on image load error in grid and modal', async () => {
    render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    const cardImg = screen.getByAltText('Radiografía Tórax - Neumonía');
    fireEvent.error(cardImg);

    expect(screen.getByText('Imagen no disponible')).toBeTruthy();
    expect(screen.queryByAltText('Radiografía Tórax - Neumonía')).toBeNull();

    const retryBtn = screen.getByRole('button', { name: 'Reintentar' });
    fireEvent.click(retryBtn);
    expect(screen.getByAltText('Radiografía Tórax - Neumonía')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' }));
    const dialog = screen.getByRole('dialog');
    const modalImg = within(dialog).getByAltText('Radiografía Tórax - Neumonía');
    fireEvent.error(modalImg);

    expect(within(dialog).getByText('Imagen no disponible')).toBeTruthy();
    expect(within(dialog).queryByAltText('Radiografía Tórax - Neumonía')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Reintentar' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reintentar' }));
    expect(within(dialog).getByAltText('Radiografía Tórax - Neumonía')).toBeTruthy();
  });

  it('resets ImageMedia failure state when image.url changes', async () => {
    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: [{ id: 'img1', url: 'https://example.com/broken.png', title: 'Imagen Clínica', category: 'Radiología', tags: [] }],
          categories: ['Radiología'],
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [{ id: 'img1', url: 'https://example.com/fixed.png', title: 'Imagen Clínica', category: 'Radiología', tags: [] }],
          categories: ['Radiología'],
          pagination: { current: 1, total: 1, total_count: 1 },
        },
      });

    render(<V2ImageBank />);
    await screen.findByText('Imagen Clínica');

    fireEvent.error(screen.getByAltText('Imagen Clínica'));
    expect(screen.getByText('Imagen no disponible')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Radiología' }));

    await waitFor(() => {
      const updatedImg = screen.getByAltText('Imagen Clínica');
      expect(updatedImg.getAttribute('src')).toBe('https://example.com/fixed.png');
    });
    expect(screen.queryByText('Imagen no disponible')).toBeNull();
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
        categories: mockCategories,
        pagination: { current: 1, total: 1, total_count: 2 },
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

  it('loads additional pages while preserving active search and category filters', async () => {
    vi.useFakeTimers();

    ImageService.getImages
      .mockResolvedValueOnce({
        data: {
          images: mockImages,
          categories: mockCategories,
          pagination: { current: 1, total: 1, total_count: 3 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[0]],
          categories: mockCategories,
          pagination: { current: 1, total: 2, total_count: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [mockImages[0]],
          categories: mockCategories,
          pagination: { current: 1, total: 2, total_count: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          images: [
            {
              id: 'img4',
              url: 'https://example.com/4.png',
              title: 'Neumonía intersticial bilateral',
              category: 'Radiología',
              tags: ['neumonia'],
            },
          ],
          categories: mockCategories,
          pagination: { current: 2, total: 2, total_count: 2 },
        },
      });

    render(<V2ImageBank />);
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Radiología' }));
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.change(screen.getByPlaceholderText('Ej. Neumonía, EKG...'), {
      target: { value: 'Neumonía' },
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(ImageService.getImages).toHaveBeenLastCalledWith({
      page: 1,
      search: 'Neumonía',
      category: 'Radiología',
    });

    const loadMoreBtn = screen.getByRole('button', { name: /Cargar más/i });
    fireEvent.click(loadMoreBtn);
    await act(async () => {
      await Promise.resolve();
    });

    expect(ImageService.getImages).toHaveBeenLastCalledWith({
      page: 2,
      search: 'Neumonía',
      category: 'Radiología',
    });
    expect(screen.getByText('Neumonía intersticial bilateral')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cargar más/i })).toBeNull();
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

  it('traps Tab focus, locks scroll, sets inert on background, and restores focus to triggering card button', async () => {
    const { container } = render(<V2ImageBank />);
    await screen.findByText('Radiografía Tórax - Neumonía');

    const triggerBtn = screen.getByRole('button', { name: 'Ver detalle de Radiografía Tórax - Neumonía' });
    triggerBtn.focus();
    fireEvent.click(triggerBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(document.body.style.overflow).toBe('hidden');
    expect(container.inert || container.getAttribute('aria-hidden') === 'true').toBe(true);

    const closeIconBtn = screen.getByLabelText('Cerrar detalle de imagen');
    const closeFooterBtn = screen.getByRole('button', { name: 'Cerrar' });
    expect(document.activeElement).toBe(closeIconBtn);

    // Shift+Tab from first wraps to last
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeFooterBtn);

    // Tab from last wraps to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeIconBtn);

    // Escape closes, clears inert & scroll lock, and restores focus to trigger button
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(Boolean(container.inert)).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();
    expect(document.activeElement).toBe(triggerBtn);
  });
});
