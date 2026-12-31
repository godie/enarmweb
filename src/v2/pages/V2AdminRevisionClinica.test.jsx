import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminRevisionClinica from './V2AdminRevisionClinica';
import ClinicalReviewService from '../../services/ClinicalReviewService';
import { showSnackbar } from '../../services/feedbackBus';

vi.mock('../../services/ClinicalReviewService');
vi.mock('../../services/feedbackBus', () => ({
  showSnackbar: vi.fn(),
}));

const DRAFT_KEY = 'enarm_revision_clinica_draft_v1:7';

const pendingCases = [
  { id: 11, name: 'Infarto agudo de miocardio', category_id: 1, status: 'pending' },
  { id: 12, name: 'Síndrome coronario agudo', category_id: 1, status: 'pending' },
];
const publishedCases = [
  {
    id: 31,
    name: 'Caso publicado',
    category_id: 1,
    status: 'published',
    moderation_notes: 'Pregunta 1: Confirmada con GPC.',
  },
];
const rejectedCases = [
  {
    id: 21,
    name: 'Caso rechazado',
    category_id: 2,
    status: 'rejected',
    rejection_reason: 'Falta referencia bibliográfica',
    moderation_notes: 'Pregunta 1: Verificar dosis de carga.',
  },
];

const caseDetails = {
  11: {
    id: 11,
    name: 'Infarto agudo de miocardio',
    description: 'Hombre de 64 años con dolor torácico opresivo y troponina elevada.',
    category_id: 1,
    status: 'pending',
    questions: [
      {
        id: 101,
        text: '¿Cuál es el diagnóstico?',
        answers: [
          { id: 1001, text: 'Opción A', is_correct: false },
          { id: 1002, text: 'Opción B', is_correct: true },
        ],
      },
      {
        id: 102,
        text: '¿Cuál es el manejo?',
        answers: [
          { id: 1003, text: 'Manejo A', is_correct: false },
          { id: 1004, text: 'Manejo B', is_correct: false },
        ],
      },
    ],
  },
  12: {
    id: 12,
    name: 'Síndrome coronario agudo',
    description: 'Mujer de 58 años con dolor precordial.',
    category_id: 1,
    status: 'pending',
    questions: [
      {
        id: 201,
        text: '¿Qué estudio solicitarías?',
        answers: [
          { id: 2001, text: 'Electrocardiograma', is_correct: false },
          { id: 2002, text: 'Radiografía de tórax', is_correct: false },
        ],
      },
    ],
  },
  21: {
    id: 21,
    name: 'Caso rechazado',
    description: 'Caso rechazado de prueba.',
    category_id: 2,
    status: 'rejected',
    rejection_reason: 'Falta referencia bibliográfica',
    moderation_notes: 'Pregunta 1: Verificar dosis de carga.',
    questions: [
      {
        id: 301,
        text: '¿Diagnóstico?',
        answers: [
          { id: 3001, text: 'Sí', is_correct: true },
          { id: 3002, text: 'No', is_correct: false },
        ],
      },
    ],
  },
  31: {
    id: 31,
    name: 'Caso publicado',
    description: 'Caso publicado de prueba.',
    category_id: 1,
    status: 'published',
    moderation_notes: 'Pregunta 1: Confirmada con GPC.',
    questions: [
      {
        id: 401,
        text: '¿Tratamiento inicial?',
        answers: [
          { id: 4001, text: 'Aspirina', is_correct: true },
          { id: 4002, text: 'Observación', is_correct: false },
        ],
      },
    ],
  },
};

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminRevisionClinica />
  </MemoryRouter>
);

const selectAllPendingAnswers = () => {
  fireEvent.click(screen.getByRole('radio', { name: /Opción B/ }));
  fireEvent.click(screen.getByRole('button', { name: /2\. ¿Cuál es el manejo\?/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Manejo B/ }));
};

describe('V2AdminRevisionClinica', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.localStorage.setItem('userInfo', JSON.stringify({ id: 7, role: 'admin' }));
    ClinicalReviewService.listAllCases.mockImplementation(async (status) => {
      if (status === 'rejected') return rejectedCases;
      if (status === 'published') return publishedCases;
      return pendingCases;
    });
    ClinicalReviewService.getReviewSummary.mockResolvedValue({
      data: { pending: 2, published: 3, rejected: 1 },
    });
    ClinicalReviewService.getReviewCounts.mockResolvedValue({
      pending: 2,
      rejected: 1,
      published: 3,
    });
    ClinicalReviewService.getCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Cardiología' },
        { id: 2, name: 'Pediatría' },
      ],
    });
    ClinicalReviewService.getCase.mockImplementation(async (id) => ({
      data: caseDetails[id],
    }));
    ClinicalReviewService.saveCorrectAnswers.mockResolvedValue({ data: {} });
    ClinicalReviewService.saveModerationNotes.mockResolvedValue({ data: {} });
    ClinicalReviewService.reopenCase.mockResolvedValue({ data: { id: 21, status: 'pending' } });
    ClinicalReviewService.approveCase.mockResolvedValue({ data: { id: 11, status: 'published' } });
    ClinicalReviewService.rejectCase.mockResolvedValue({ data: { id: 11, status: 'rejected' } });
  });

  it('renders the review queue with summary counts, progress and no visible V2 text', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Revisión clínica' })).toBeInTheDocument();
    expect(screen.getByText('Valida la respuesta correcta de cada caso antes de publicarlo.')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar por título o especialidad')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pendientes 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Rechazados 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicados 3' })).toBeInTheDocument();
    expect(screen.getByText('4 de 6 revisados')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
    expect(await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
    expect(screen.getByText('Viñeta clínica')).toBeInTheDocument();
    expect(screen.getByText('Hombre de 64 años con dolor torácico opresivo y troponina elevada.')).toBeInTheDocument();
    expect(screen.queryByText(/V2/)).toBeNull();
    expect(document.querySelector('.v2-rc-page')).not.toHaveAttribute('aria-live');
    expect(ClinicalReviewService.getCase).toHaveBeenCalledWith(11);
    expect(ClinicalReviewService.getReviewSummary).toHaveBeenCalledTimes(1);
    expect(ClinicalReviewService.getReviewCounts).not.toHaveBeenCalled();
  });

  it('falls back to client-side status counts when review_summary fails', async () => {
    ClinicalReviewService.getReviewSummary.mockRejectedValue(new Error('summary unavailable'));
    renderPage();

    expect(await screen.findByText('4 de 6 revisados')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67');
    expect(ClinicalReviewService.getReviewSummary).toHaveBeenCalled();
    expect(ClinicalReviewService.getReviewCounts).toHaveBeenCalled();
  });

  it('filters by status and filters the loaded list by title or specialty', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.change(screen.getByPlaceholderText('Buscar por título o especialidad'), { target: { value: 'pediatr' } });
    expect(screen.queryByRole('button', { name: /Infarto agudo de miocardio/ })).not.toBeInTheDocument();
    expect(screen.getByText('No encontramos casos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rechazados 1' }));
    await waitFor(() => expect(ClinicalReviewService.listAllCases).toHaveBeenCalledWith('rejected'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Caso rechazado' })).toBeInTheDocument();
    expect(screen.getByText('Falta referencia bibliográfica')).toBeInTheDocument();
  });

  it('shows one-correct radio groups without preselecting API is_correct and gates Publicar until every question is answered', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    const optionB = screen.getByRole('radio', { name: /Opción B/ });
    expect(optionB).not.toBeChecked();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Publicar caso/ })).toBeDisabled();

    expect(screen.getByText('Sin cambios locales')).toBeInTheDocument();
    expect(screen.queryByText('cloud_done')).not.toBeInTheDocument();

    fireEvent.click(optionB);
    expect(optionB).toBeChecked();
    expect(screen.getByRole('button', { name: /Publicar caso/ })).toBeDisabled();
    expect(screen.getByText('Borrador local · hace un momento')).toBeInTheDocument();
    expect(screen.queryByText('cloud_done')).not.toBeInTheDocument();
    const savedAfterFirst = JSON.parse(window.localStorage.getItem(DRAFT_KEY));
    expect(savedAfterFirst['11'].selections).toEqual({ 101: '1002' });

    fireEvent.click(screen.getByRole('button', { name: /2\. ¿Cuál es el manejo\?/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Manejo A/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Manejo B/ }));
    expect(screen.getByRole('radio', { name: /Manejo A/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Manejo B/ })).toBeChecked();
    expect(screen.getByText('2 de 2 preguntas respondidas')).toBeInTheDocument();
    expect(screen.getByText('Todo listo para publicar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Publicar caso/ })).toBeEnabled();
  });

  it('autosaves the optional note and restores the local draft on reload', async () => {
    const { unmount } = renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('radio', { name: /Opción B/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: 'Correlacionar con troponina.' },
    });

    const saved = JSON.parse(window.localStorage.getItem(DRAFT_KEY));
    expect(saved['11'].notes['101']).toBe('Correlacionar con troponina.');
    unmount();

    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });
    expect(screen.getByRole('radio', { name: /Opción B/ })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' })).toHaveValue('Correlacionar con troponina.');
  });

  it('saves selections, publishes and refreshes summary when Publicar caso is clicked', async () => {
    ClinicalReviewService.getReviewSummary
      .mockResolvedValueOnce({ data: { pending: 2, published: 3, rejected: 1 } })
      .mockResolvedValue({ data: { pending: 1, published: 4, rejected: 1 } });
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    selectAllPendingAnswers();
    fireEvent.click(screen.getByRole('button', { name: /Publicar caso/ }));

    await waitFor(() => expect(ClinicalReviewService.saveCorrectAnswers).toHaveBeenCalledWith(
      11,
      caseDetails[11].questions,
      { 101: '1002', 102: '1004' }
    ));
    expect(ClinicalReviewService.approveCase).toHaveBeenCalledWith(11);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Síndrome coronario agudo' })).toBeInTheDocument());
    expect(screen.getByText('5 de 6 revisados')).toBeInTheDocument();
    expect(ClinicalReviewService.getReviewSummary).toHaveBeenCalledTimes(2);
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11']).toBeUndefined();
  });

  it('shows a neutral Spanish message for API 422 invalid_key without losing the draft', async () => {
    ClinicalReviewService.approveCase.mockRejectedValue({
      response: {
        status: 422,
        data: { error: 'La contribución no tiene una clave de respuesta válida' },
      },
    });
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    selectAllPendingAnswers();
    fireEvent.click(screen.getByRole('button', { name: /Publicar caso/ }));

    const feedback = await screen.findByRole('status');
    expect(feedback).toHaveTextContent('Aún no se puede publicar este caso. Revisa que cada pregunta tenga exactamente una respuesta correcta.');
    expect(feedback).not.toHaveTextContent('invalid_key');
    expect(screen.getByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Manejo B/ })).toBeChecked();
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11'].selections).toEqual({ 101: '1002', 102: '1004' });
  });

  it('requires a rejection reason, sends it trimmed, refreshes summary and advances to the next case', async () => {
    ClinicalReviewService.getReviewSummary
      .mockResolvedValueOnce({ data: { pending: 2, published: 3, rejected: 1 } })
      .mockResolvedValue({ data: { pending: 1, published: 3, rejected: 2 } });
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('button', { name: /^Rechazar$/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Rechazar caso' })).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Confirmar rechazo' });
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo *'), { target: { value: '   ' } });
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo *'), {
      target: { value: '  Falta referencia bibliográfica  ' },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    await waitFor(() => expect(ClinicalReviewService.rejectCase).toHaveBeenCalledWith(11, 'Falta referencia bibliográfica'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { level: 2, name: 'Síndrome coronario agudo' })).toBeInTheDocument();
    expect(screen.getByText('5 de 6 revisados')).toBeInTheDocument();
    expect(ClinicalReviewService.getReviewSummary).toHaveBeenCalledTimes(2);
  });

  it('retries loading the detail after a network error', async () => {
    ClinicalReviewService.getCase.mockRejectedValueOnce(new Error('network'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el caso clínico.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
    expect(ClinicalReviewService.getCase).toHaveBeenCalledTimes(2);
  });

  it('does not navigate cases with Alt+Arrow while typing in the search or note fields', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      key: 'ArrowRight',
      altKey: true,
    });
    expect(ClinicalReviewService.getCase).not.toHaveBeenCalledWith(12);
    expect(screen.getByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByPlaceholderText('Buscar por título o especialidad'), {
      key: 'ArrowRight',
      altKey: true,
    });
    expect(ClinicalReviewService.getCase).not.toHaveBeenCalledWith(12);
    expect(screen.getByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
  });

  it('scopes local drafts to the current admin user', async () => {
    const { unmount } = renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });
    fireEvent.click(screen.getByRole('radio', { name: /Opción B/ }));
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11'].selections).toEqual({ 101: '1002' });
    unmount();

    window.localStorage.setItem('userInfo', JSON.stringify({ id: 8, role: 'admin' }));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });
    expect(screen.getByRole('radio', { name: /Opción B/ })).not.toBeChecked();
    expect(JSON.parse(window.localStorage.getItem('enarm_revision_clinica_draft_v1:8') || '{}')).toEqual({});
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11'].selections).toEqual({ 101: '1002' });
  });

  it('refreshes queue and counts when approve returns 404 because another admin already moderated', async () => {
    ClinicalReviewService.approveCase.mockRejectedValue({ response: { status: 404 } });
    let pendingCalls = 0;
    ClinicalReviewService.listAllCases.mockImplementation(async (status) => {
      if (status === 'pending') {
        pendingCalls += 1;
        return pendingCalls === 1 ? pendingCases : [pendingCases[1]];
      }
      if (status === 'rejected') return rejectedCases;
      return [];
    });
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    selectAllPendingAnswers();
    fireEvent.click(screen.getByRole('button', { name: /Publicar caso/ }));

    expect(await screen.findByText('Este caso ya fue revisado por otra persona. Actualizamos la cola.')).toBeInTheDocument();
    await waitFor(() => expect(ClinicalReviewService.getReviewSummary).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('heading', { level: 2, name: 'Síndrome coronario agudo' })).toBeInTheDocument();
  });

  it('navigates between cases with Alt+Left and Alt+Right', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Síndrome coronario agudo' })).toBeInTheDocument());
    expect(ClinicalReviewService.getCase).toHaveBeenCalledWith(12);

    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument());
    expect(ClinicalReviewService.getCase).toHaveBeenCalledWith(11);
  });

  it('shows the completed empty state when there are no pending cases left', async () => {
    ClinicalReviewService.listAllCases.mockImplementation(async (status) => {
      if (status === 'rejected') return rejectedCases;
      return [];
    });
    ClinicalReviewService.getReviewSummary.mockResolvedValue({
      data: { pending: 0, published: 84, rejected: 13 },
    });

    renderPage();

    expect(await screen.findByRole('heading', { level: 2, name: 'Revisión completada' })).toBeInTheDocument();
    expect(screen.getAllByText('97 de 97 revisados').length).toBeGreaterThan(0);
    expect(screen.getByText('84 publicados')).toBeInTheDocument();
    expect(screen.getByText('13 rechazados')).toBeInTheDocument();
    expect(screen.getByText('No hay casos pendientes')).toBeInTheDocument();
    expect(screen.getByText('Los casos rechazados se pueden volver a abrir cambiando el filtro.')).toBeInTheDocument();
  });

  it('persists serialized per-question notes when publishing a case and clears the local draft only on success', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('radio', { name: /Opción B/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: '  Confirmar elevación del ST.  ' },
    });
    expect(screen.getByText('Borrador local · hace un momento')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /2\. ¿Cuál es el manejo\?/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Manejo B/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: 'Dosis de carga de AAS.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Publicar caso/ }));

    await waitFor(() => expect(ClinicalReviewService.saveCorrectAnswers).toHaveBeenCalledWith(
      11,
      caseDetails[11].questions,
      { 101: '1002', 102: '1004' },
      'Pregunta 1: Confirmar elevación del ST.\nPregunta 2: Dosis de carga de AAS.'
    ));
    expect(ClinicalReviewService.approveCase).toHaveBeenCalledWith(11);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11']).toBeUndefined());
  });

  it('persists per-question notes before rejecting and preserves the local draft if note save fails', async () => {
    ClinicalReviewService.saveModerationNotes.mockRejectedValueOnce(new Error('save failed'));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: 'Falta citar GPC mexicana.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Rechazar$/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo *'), {
      target: { value: 'Referencia desactualizada' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rechazo' }));

    expect(await within(dialog).findByText('No se pudieron guardar las notas de revisión. Inténtalo de nuevo.')).toBeInTheDocument();
    expect(ClinicalReviewService.rejectCase).not.toHaveBeenCalled();
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11'].notes['101']).toBe('Falta citar GPC mexicana.');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rechazo' }));
    await waitFor(() => expect(ClinicalReviewService.saveModerationNotes).toHaveBeenLastCalledWith(
      11,
      'Pregunta 1: Falta citar GPC mexicana.'
    ));
    await waitFor(() => expect(ClinicalReviewService.rejectCase).toHaveBeenCalledWith(11, 'Referencia desactualizada'));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY))['11']).toBeUndefined());
  });

  it('displays Notas de revisión on published and rejected cases alongside Motivo del rechazo', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('button', { name: 'Rechazados 1' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Caso rechazado' })).toBeInTheDocument();
    expect(screen.getByText('Motivo del rechazo')).toBeInTheDocument();
    expect(screen.getByText('Falta referencia bibliográfica')).toBeInTheDocument();
    expect(screen.getByText('Notas de revisión')).toBeInTheDocument();
    expect(screen.getByText('Pregunta 1: Verificar dosis de carga.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reabrir caso/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Publicados 3' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Caso publicado' })).toBeInTheDocument();
    expect(screen.getByText('Notas de revisión')).toBeInTheDocument();
    expect(screen.getByText('Pregunta 1: Confirmada con GPC.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reabrir caso/ })).not.toBeInTheDocument();
  });

  it('reopens a rejected case, updates counts, removes it from Rechazados, and shows inline confirmation', async () => {
    ClinicalReviewService.getReviewSummary
      .mockResolvedValueOnce({ data: { pending: 2, published: 3, rejected: 1 } })
      .mockResolvedValue({ data: { pending: 3, published: 3, rejected: 0 } });
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('button', { name: 'Rechazados 1' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Caso rechazado' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reabrir caso/ }));

    await waitFor(() => expect(ClinicalReviewService.reopenCase).toHaveBeenCalledWith(21));
    expect(await screen.findByRole('status')).toHaveTextContent('Caso reabierto. Ahora está disponible en Pendientes.');
    expect(screen.getByRole('button', { name: 'Pendientes 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rechazados 0' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Caso rechazado' })).not.toBeInTheDocument();
  });

  it('shows an error alert and keeps the rejected case when reopening fails', async () => {
    ClinicalReviewService.reopenCase.mockRejectedValueOnce(new Error('network'));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.click(screen.getByRole('button', { name: 'Rechazados 1' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Caso rechazado' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reabrir caso/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo reabrir el caso. Inténtalo de nuevo.');
    expect(screen.getByRole('heading', { level: 2, name: 'Caso rechazado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rechazados 1' })).toBeInTheDocument();
  });

  it('preserves previous moderation notes across reject -> reopen -> add note -> moderate again', async () => {
    let serverCase = { ...caseDetails[11], moderation_notes: '' };
    const queueItem = () => ({ id: 11, name: serverCase.name, category_id: 1, status: serverCase.status });

    ClinicalReviewService.listAllCases.mockImplementation(async (status) => (
      serverCase.status === status ? [queueItem()] : []
    ));
    ClinicalReviewService.getCase.mockImplementation(async () => ({ data: { ...serverCase } }));
    ClinicalReviewService.getReviewSummary.mockImplementation(async () => ({
      data: serverCase.status === 'pending'
        ? { pending: 1, published: 0, rejected: 0 }
        : { pending: 0, published: 0, rejected: 1 },
    }));
    ClinicalReviewService.saveModerationNotes.mockImplementation(async (_id, notes) => {
      serverCase = { ...serverCase, moderation_notes: notes };
      return { data: {} };
    });
    ClinicalReviewService.rejectCase.mockImplementation(async (_id, reason) => {
      serverCase = { ...serverCase, status: 'rejected', rejection_reason: reason };
      return { data: { id: 11, status: 'rejected' } };
    });
    ClinicalReviewService.reopenCase.mockImplementation(async () => {
      serverCase = { ...serverCase, status: 'pending' };
      return { data: { id: 11, status: 'pending' } };
    });

    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: 'Nota inicial de revisión.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Rechazar$/ }));
    let dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo *'), {
      target: { value: 'Falta referencia inicial' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rechazo' }));
    await waitFor(() => expect(ClinicalReviewService.rejectCase).toHaveBeenCalledWith(11, 'Falta referencia inicial'));
    await waitFor(() => expect(ClinicalReviewService.saveModerationNotes).toHaveBeenCalledWith(
      11,
      'Pregunta 1: Nota inicial de revisión.'
    ));

    fireEvent.click(screen.getByRole('button', { name: /^Rechazados/ }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
    expect(screen.getByText('Notas de revisión')).toBeInTheDocument();
    expect(screen.getByText('Pregunta 1: Nota inicial de revisión.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reabrir caso/ }));
    await waitFor(() => expect(ClinicalReviewService.reopenCase).toHaveBeenCalledWith(11));
    expect(await screen.findByRole('status')).toHaveTextContent('Caso reabierto. Ahora está disponible en Pendientes.');

    fireEvent.click(screen.getByRole('button', { name: /^Pendientes/ }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Infarto agudo de miocardio' })).toBeInTheDocument();
    expect(screen.getByText('Notas de revisión anteriores')).toBeInTheDocument();
    expect(screen.getByText('Pregunta 1: Nota inicial de revisión.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /2\. ¿Cuál es el manejo\?/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nota opcional para esta pregunta' }), {
      target: { value: 'Agregar control de troponina.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Rechazar$/ }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo del rechazo *'), {
      target: { value: 'Falta seguimiento' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rechazo' }));

    await waitFor(() => expect(ClinicalReviewService.rejectCase).toHaveBeenLastCalledWith(11, 'Falta seguimiento'));
    expect(ClinicalReviewService.saveModerationNotes).toHaveBeenLastCalledWith(
      11,
      'Pregunta 1: Nota inicial de revisión.\nPregunta 2: Agregar control de troponina.'
    );
  });

  it('muestra un snackbar de error cuando falla la carga de especialidades', async () => {
    ClinicalReviewService.getCategories.mockRejectedValue(new Error('network down'));
    renderPage();

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        'No se pudieron cargar las especialidades. Inténtalo de nuevo.',
        { variant: 'error' }
      );
    });
  });
});
