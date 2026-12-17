import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
});
