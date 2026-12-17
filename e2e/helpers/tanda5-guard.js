export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const CREATE_FIELDS = {
  user: { wrapper: 'user', markerField: 'username', markerPrefix: /^e2e_t5_/i },
  flashcard: { wrapper: null, markerField: 'front', markerPrefix: /^E2E T5 / },
  clinical_case: { wrapper: 'clinical_case', markerField: 'name', markerPrefix: /^E2E T5 / },
  exam: { wrapper: 'exam', markerField: 'name', markerPrefix: /^E2E T5 / },
  achievement: { wrapper: 'achievement', markerField: 'name', markerPrefix: /^E2E T5 / },
  question: { wrapper: 'question', markerField: 'text', markerPrefix: /^E2E T5 / },
};

const MUTATION_PATTERNS = [
  [/^\/users\/(\d+)$/, 'user'],
  [/^\/v2\/admin\/flashcards\/(\d+)$/, 'flashcard'],
  [/^\/clinical_cases\/(\d+)$/, 'clinical_case'],
  [/^\/exams\/(\d+)$/, 'exam'],
  [/^\/achievements\/(\d+)$/, 'achievement'],
  [/^\/questions\/(\d+)$/, 'question'],
];

export function parseMutationTarget(pathname) {
  for (const [pattern, type] of MUTATION_PATTERNS) {
    const match = pathname.match(pattern);
    if (match) return { type, id: Number(match[1]) };
  }
  return null;
}

function parseJson(raw) {
  if (raw === null || raw === undefined || raw === '') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export class Tanda5WriteGuard {
  constructor({
    verifyMarker = async () => ({ found: true }),
    allowPublishedFlashcards = false,
    apiOrigin = null,
  } = {}) {
    this.verifyMarker = verifyMarker;
    this.allowPublishedFlashcards = allowPublishedFlashcards;
    this.apiOrigin = apiOrigin;
    this.expectedCreates = [];
    this.expectedMutations = [];
    this.blocked = [];
  }

  expectCreate({ type, origin, pathname, marker, expectedQuestionIds = null }) {
    const config = CREATE_FIELDS[type];
    if (!config) throw new Error(`Tipo de alta no soportado: ${type}`);
    if (!config.markerPrefix.test(String(marker || ''))) throw new Error(`Marcador inválido para alta ${type}`);
    let allowedQuestionIds = null;
    if (type === 'exam') {
      if (!Array.isArray(expectedQuestionIds) || expectedQuestionIds.length === 0) {
        throw new Error('alta exam requiere expectedQuestionIds no vacío');
      }
      if (expectedQuestionIds.some((id) => typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)) {
        throw new Error('IDs de preguntas esperados inválidos');
      }
      if (new Set(expectedQuestionIds).size !== expectedQuestionIds.length) {
        throw new Error('IDs de preguntas esperados duplicados');
      }
      allowedQuestionIds = [...expectedQuestionIds];
    } else if (expectedQuestionIds !== null && expectedQuestionIds !== undefined) {
      throw new Error('IDs de preguntas esperados solo aplican a alta exam');
    }
    const item = { type, origin, pathname, marker, allowedQuestionIds, authorized: false, responseHandled: false };
    this.expectedCreates.push(item);
    return item;
  }

  expectMutation({ method, type, id, marker }) {
    const item = {
      method: String(method).toUpperCase(),
      type,
      id: Number(id),
      marker,
      authorized: false,
    };
    this.expectedMutations.push(item);
    return item;
  }

  validateCreate(item, payload) {
    const config = CREATE_FIELDS[item.type];
    const body = config.wrapper ? payload?.[config.wrapper] : payload;
    if (!body || typeof body !== 'object') throw new Error('payload de alta inválido');
    const marker = body[config.markerField];
    if (marker !== item.marker || !config.markerPrefix.test(String(marker || ''))) {
      throw new Error('marcador de alta no coincide');
    }
    if (item.type === 'clinical_case' && body.status !== 'pending') {
      throw new Error('el alta de caso debe ser pending');
    }
    if (item.type === 'exam' && body.active !== false) {
      throw new Error('el alta de examen debe ser active:false');
    }
    if (item.type === 'exam') {
      if (!Array.isArray(item.allowedQuestionIds) || item.allowedQuestionIds.length === 0) {
        throw new Error('el alta de examen requiere IDs de preguntas autorizados');
      }
      const attrs = body.exam_questions_attributes;
      if (!Array.isArray(attrs) || attrs.length === 0) {
        throw new Error('el alta de examen debe incluir preguntas de la corrida');
      }
      const ids = attrs.map((entry) => entry?.question_id);
      if (ids.some((id) => typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)) {
        throw new Error('el alta de examen incluye IDs de pregunta inválidos');
      }
      if (new Set(ids).size !== ids.length) {
        throw new Error('el alta de examen incluye preguntas duplicadas');
      }
      const allowed = new Set(item.allowedQuestionIds);
      if (ids.length !== allowed.size || ids.some((id) => !allowed.has(id))) {
        throw new Error('el alta de examen no coincide con las preguntas de la corrida');
      }
    }
    if (item.type === 'flashcard' && !this.allowPublishedFlashcards) {
      throw new Error('alta de flashcard publicada solo permitida en entorno aislado');
    }
  }

  async evaluateRequest(method, url, postData) {
    const upper = String(method || '').toUpperCase();
    if (SAFE_METHODS.has(upper)) return { action: 'continue' };
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { action: 'abort', blocked: { method: upper, type: 'unknown', id: null, reason: 'url inválida' } };
    }
    const origin = parsedUrl.origin;
    const pathname = parsedUrl.pathname;

    if (upper === 'POST') {
      const item = this.expectedCreates.find(
        (candidate) => !candidate.authorized && candidate.origin === origin && candidate.pathname === pathname
      );
      if (!item) {
        return { action: 'abort', blocked: { method: upper, type: 'unexpected', id: null, reason: 'alta no prevista' } };
      }
      const payload = parseJson(postData);
      if (payload === null) {
        return { action: 'abort', blocked: { method: upper, type: item.type, id: null, reason: 'payload inválido' } };
      }
      try {
        this.validateCreate(item, payload);
      } catch (err) {
        return { action: 'abort', blocked: { method: upper, type: item.type, id: null, reason: err.message } };
      }
      item.authorized = true;
      return { action: 'continue', create: item };
    }

    if (['PUT', 'PATCH', 'DELETE'].includes(upper)) {
      const target = parseMutationTarget(pathname);
      if (!this.apiOrigin || origin !== this.apiOrigin) {
        return {
          action: 'abort',
          blocked: {
            method: upper,
            type: target?.type || 'unexpected',
            id: target?.id ?? null,
            reason: 'origen no previsto',
          },
        };
      }
      if (!target) {
        return { action: 'abort', blocked: { method: upper, type: 'unexpected', id: null, reason: 'ruta de mutación no prevista' } };
      }
      const item = this.expectedMutations.find(
        (candidate) => !candidate.authorized
          && candidate.method === upper
          && candidate.type === target.type
          && candidate.id === target.id
      );
      if (!item) {
        return { action: 'abort', blocked: { method: upper, type: target.type, id: target.id, reason: 'mutación no prevista' } };
      }
      const verdict = await this.verifyMarker(item.type, item.id, item.marker);
      if (!verdict?.found) {
        return { action: 'abort', blocked: { method: upper, type: item.type, id: item.id, reason: 'marcador no verificado' } };
      }
      item.authorized = true;
      return { action: 'continue', mutation: item };
    }

    return { action: 'abort', blocked: { method: upper, type: 'unexpected', id: null, reason: 'método de escritura no previsto' } };
  }

  async install(context) {
    return context.route('**/*', async (route) => {
      const request = route.request();
      const decision = await this.evaluateRequest(request.method(), request.url(), request.postData());
      if (decision.action === 'continue') return route.continue();
      this.blocked.push(decision.blocked);
      return route.abort('blockedbyclient');
    });
  }
}
