import { requireE2EEnv } from './env.js';

export const T5_WEB_URL = 'https://enarm.godieboy.com';
export const T5_API_URL = 'https://enarmapi.godieboy.com';
export const T5_CATEGORY_ID = 1;
export const T5_PREFIX = 'E2E T5 ';
const REQUEST_TIMEOUT_MS = 15000;

let adminSession = null;
let playerToken = null;

export function assertProductionPair(webUrl, apiUrl) {
  const expectedWeb = new URL(T5_WEB_URL).origin;
  const expectedApi = new URL(T5_API_URL).origin;
  if (!webUrl || !apiUrl) throw new Error('Entorno Tanda 5 sin UI/API configurados');
  if (new URL(webUrl).origin !== expectedWeb || new URL(apiUrl).origin !== expectedApi) {
    throw new Error('Entorno Tanda 5 no coincide con el par de producción previsto');
  }
}

export function uniqueTag(label) {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `${T5_PREFIX}${label} ${stamp}`;
}

export function uniqueEmail() {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e.t5.${stamp}@e2e.test`;
}

export function uniqueUsername() {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e_t5_${stamp}`;
}

export function randomPassword() {
  return `E2E-${crypto.randomUUID()}-Aa1!`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'timeout' : 'red';
    throw new Error(`Fetch ${options.method || 'GET'} falló (${reason})`);
  } finally {
    clearTimeout(timer);
  }
}

async function loginApi(emailVar, passwordVar) {
  const email = requireE2EEnv(emailVar);
  const password = requireE2EEnv(passwordVar);
  const res = await fetchWithTimeout(`${T5_API_URL}/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login API falló para ${emailVar} (HTTP ${res.status})`);
  const data = await res.json();
  if (!data?.token) throw new Error(`Login API sin token para ${emailVar}`);
  return data;
}

export async function loginAdminSession() {
  if (!adminSession) adminSession = await loginApi('E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD');
  return adminSession;
}

export async function getAdminToken() {
  const session = await loginAdminSession();
  return session.token;
}

export async function getPlayerToken() {
  if (!playerToken) {
    const data = await loginApi('E2E_PLAYER_EMAIL', 'E2E_PLAYER_PASSWORD');
    playerToken = data.token;
  }
  return playerToken;
}

export async function api(token, method, path, body) {
  const res = await fetchWithTimeout(`${T5_API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

export async function publicApi(method, path, body) {
  const res = await fetchWithTimeout(`${T5_API_URL}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

export async function getStableCategoryId() {
  const res = await publicApi('GET', '/categories');
  const categories = Array.isArray(res.data) ? res.data : [];
  const found = categories.find((category) => Number(category.id) === T5_CATEGORY_ID);
  if (!found) throw new Error(`Categoría estable ${T5_CATEGORY_ID} no disponible`);
  return T5_CATEGORY_ID;
}

const TYPE_CONFIG = {
  user: {
    markerField: 'username',
    markerPrefix: /^e2e_t5_/i,
    getPath: (id) => `/users/${id}`,
    deletePath: (id) => `/users/${id}`,
  },
  flashcard: {
    markerField: 'front',
    markerPrefix: /^E2E T5 /,
    getPath: (id) => `/flashcards/${id}`,
    deletePath: (id) => `/v2/admin/flashcards/${id}`,
  },
  clinical_case: {
    markerField: 'name',
    markerPrefix: /^E2E T5 /,
    getPath: (id) => `/clinical_cases/${id}`,
    deletePath: (id) => `/clinical_cases/${id}`,
  },
  exam: {
    markerField: 'name',
    markerPrefix: /^E2E T5 /,
    getPath: (id) => `/exams/${id}`,
    deletePath: (id) => `/exams/${id}`,
  },
  question: {
    markerField: 'text',
    markerPrefix: /^E2E T5 /,
    getPath: (id) => `/questions/${id}`,
    deletePath: (id) => `/questions/${id}`,
  },
  achievement: {
    markerField: 'name',
    markerPrefix: /^E2E T5 /,
    listPath: '/achievements',
    deletePath: (id) => `/achievements/${id}`,
  },
};

const MUTATION_PATTERNS = [
  [/^\/users\/(\d+)$/, 'user'],
  [/^\/v2\/admin\/flashcards\/(\d+)$/, 'flashcard'],
  [/^\/clinical_cases\/(\d+)$/, 'clinical_case'],
  [/^\/exams\/(\d+)$/, 'exam'],
  [/^\/achievements\/(\d+)$/, 'achievement'],
  [/^\/questions\/(\d+)$/, 'question'],
];

function parseMutationTarget(pathname) {
  for (const [pattern, type] of MUTATION_PATTERNS) {
    const match = pathname.match(pattern);
    if (match) return { type, id: Number(match[1]) };
  }
  return null;
}

function markerOf(type, resource) {
  return resource?.[TYPE_CONFIG[type].markerField];
}

function assertMarker(type, resource, expectedMarker) {
  const config = TYPE_CONFIG[type];
  const actual = markerOf(type, resource);
  if (actual !== expectedMarker || !config.markerPrefix.test(String(actual || ''))) {
    throw new Error(`Marcador no coincide para ${type}#${resource?.id ?? '?'}`);
  }
  if (type === 'user' && !/^e2e\.t5\./i.test(String(resource?.email || ''))) {
    throw new Error(`Email de usuario sin prefijo e2e.t5 en #${resource?.id ?? '?'}`);
  }
}

function safeReason(err) {
  const message = String(err?.message || 'error');
  return message.replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 180);
}

export async function getResourceById(type, id) {
  const config = TYPE_CONFIG[type];
  if (!config) throw new Error(`Tipo de recurso no soportado: ${type}`);
  const token = await getAdminToken();
  if (config.listPath) {
    const res = await api(token, 'GET', config.listPath);
    if (res.status !== 200) throw new Error(`GET ${type}#${id} HTTP ${res.status}`);
    const list = Array.isArray(res.data) ? res.data : [];
    const resource = list.find((item) => Number(item.id) === Number(id)) || null;
    return { status: resource ? 200 : 404, resource };
  }
  const res = await api(token, 'GET', config.getPath(id));
  if (res.status === 404) return { status: 404, resource: null };
  if (res.status !== 200) throw new Error(`GET ${type}#${id} HTTP ${res.status}`);
  if (res.data && Number(res.data.id) !== Number(id)) {
    throw new Error(`GET ${type}#${id} devolvió otro ID`);
  }
  return { status: 200, resource: res.data };
}

export async function verifyResourceMarker(type, id, marker) {
  const result = await getResourceById(type, id);
  if (result.status === 404) return { found: false };
  assertMarker(type, result.resource, marker);
  return { found: true, resource: result.resource };
}

export class ResourceRegistry {
  constructor() {
    this.resources = new Map();
    this.blockedMutations = [];
    this.cleanupFailures = [];
  }

  key(type, id) {
    return `${type}:${Number(id)}`;
  }

  register(type, id, marker) {
    const config = TYPE_CONFIG[type];
    if (!config) throw new Error(`Tipo no registrable: ${type}`);
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new Error(`Alta ${type} sin ID válido; no se buscará objetivo para limpiar`);
    }
    const expectedStart = type === 'user' ? 'e2e_t5_' : T5_PREFIX;
    if (!config.markerPrefix.test(String(marker || '')) || !String(marker).startsWith(expectedStart)) {
      throw new Error(`Marcador inválido para ${type}#${numericId}`);
    }
    const entry = { type, id: numericId, marker, cleaned: false };
    this.resources.set(this.key(type, numericId), entry);
    return entry;
  }

  registerCreateResponse(type, response, expectedMarker) {
    const config = TYPE_CONFIG[type];
    if (!response || ![200, 201].includes(response.status())) {
      throw new Error(`Alta ${type} falló (HTTP ${response?.status?.() ?? 'sin respuesta'})`);
    }
    return response.json().then((body) => {
      if (!body || !body.id) throw new Error(`Alta ${type} sin ID en la respuesta`);
      const actual = markerOf(type, body);
      if (actual !== expectedMarker || !config.markerPrefix.test(String(actual || ''))) {
        throw new Error(`Alta ${type} devolvió marcador inesperado`);
      }
      return this.register(type, body.id, expectedMarker);
    });
  }

  has(type, id) {
    return this.resources.has(this.key(type, id));
  }

  get(type, id) {
    return this.resources.get(this.key(type, id)) || null;
  }

  recordBlocked(type, id, method) {
    this.blockedMutations.push({ method, type, id: id ? Number(id) : null });
  }

  assertNoBlockedMutations() {
    if (this.blockedMutations.length > 0) {
      const summary = this.blockedMutations.map((m) => `${m.method} ${m.type}${m.id ? `#${m.id}` : ''}`).join(', ');
      throw new Error(`Mutación bloqueada fuera de IDs registrados: ${summary}`);
    }
  }

  installGuard(page) {
    const apiOrigin = new URL(T5_API_URL).origin;
    return page.route(`${apiOrigin}/**`, async (route) => {
      const request = route.request();
      const method = request.method();
      if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
        return route.continue();
      }
      const pathname = new URL(request.url()).pathname;
      if (method === 'POST') {
        if (pathname === '/categories' || pathname.startsWith('/categories/')) {
          this.recordBlocked('category', null, method);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      }
      const target = parseMutationTarget(pathname);
      if (!target || !this.has(target.type, target.id)) {
        this.recordBlocked(target?.type || 'unknown', target?.id || null, method);
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
  }

  async verifyBeforeMutation(type, id, marker) {
    const entry = this.get(type, id);
    if (!entry || entry.marker !== marker) {
      throw new Error(`Mutación bloqueada: ${type}#${id} no está registrado con ese marcador`);
    }
    const checked = await verifyResourceMarker(type, id, marker);
    if (!checked.found) throw new Error(`Recurso ${type}#${id} no existe; se cancela la mutación`);
  }

  async cleanupOne(entry) {
    const before = await getResourceById(entry.type, entry.id);
    if (before.status === 404) return;
    if (before.status !== 200) throw new Error(`verificación previa HTTP ${before.status}`);
    assertMarker(entry.type, entry.resource, entry.marker);
    const token = await getAdminToken();
    const res = await api(token, 'DELETE', TYPE_CONFIG[entry.type].deletePath(entry.id));
    if (![200, 204, 404].includes(res.status)) {
      throw new Error(`DELETE HTTP ${res.status}`);
    }
    const after = await getResourceById(entry.type, entry.id);
    if (after.status !== 404) throw new Error(`sigue existiendo tras DELETE (HTTP ${after.status})`);
  }

  async cleanupAndAssert() {
    this.cleanupFailures = [];
    const entries = Array.from(this.resources.values()).reverse();
    for (const entry of entries) {
      if (entry.cleaned) continue;
      try {
        await this.cleanupOne(entry);
        entry.cleaned = true;
      } catch (err) {
        this.cleanupFailures.push(`${entry.type}#${entry.id}: ${safeReason(err)}`);
      }
    }
    let blockedError = null;
    try {
      this.assertNoBlockedMutations();
    } catch (err) {
      blockedError = err;
    }
    const problems = [];
    if (this.cleanupFailures.length > 0) {
      problems.push(`Limpieza Tanda 5 incompleta: ${this.cleanupFailures.join(' | ')}`);
    }
    if (blockedError) problems.push(blockedError.message);
    if (problems.length > 0) throw new Error(problems.join(' | '));
  }
}

export async function createPendingCase(registry, name, description) {
  if (!String(name || '').startsWith(T5_PREFIX) || !String(description || '').startsWith(T5_PREFIX)) {
    throw new Error('Caso pendiente sin prefijo E2E T5');
  }
  const categoryId = await getStableCategoryId();
  const token = await getPlayerToken();
  const res = await api(token, 'POST', '/clinical_cases', {
    clinical_case: {
      name,
      description,
      category_id: categoryId,
      questions_attributes: [
        {
          text: uniqueTag('Pregunta contribución'),
          answers_attributes: [
            { text: uniqueTag('Opción correcta'), is_correct: true },
            { text: uniqueTag('Opción incorrecta'), is_correct: false },
          ],
        },
      ],
    },
  });
  if (res.status !== 201 || !res.data?.id || res.data.name !== name) {
    throw new Error(`No se pudo crear el caso pendiente E2E (HTTP ${res.status})`);
  }
  const entry = registry.register('clinical_case', res.data.id, name);
  return { ...res.data, registryId: entry.id };
}

export async function createRegisteredPendingCase(registry, name, description, questions) {
  if (!String(name || '').startsWith(T5_PREFIX) || !String(description || '').startsWith(T5_PREFIX)) {
    throw new Error('Caso de examen sin prefijo E2E T5');
  }
  const categoryId = await getStableCategoryId();
  const token = await getAdminToken();
  const res = await api(token, 'POST', '/clinical_cases', {
    clinical_case: {
      name,
      description,
      category_id: categoryId,
      status: 'pending',
      questions_attributes: questions.map((question) => ({
        text: question.text,
        answers_attributes: question.answers,
      })),
    },
  });
  if (res.status !== 201 || !res.data?.id || res.data.name !== name) {
    throw new Error(`No se pudo crear el caso de examen E2E (HTTP ${res.status})`);
  }
  registry.register('clinical_case', res.data.id, name);
  const detail = await getResourceById('clinical_case', res.data.id);
  if (detail.status !== 200) throw new Error('No se pudo verificar el caso de examen E2E');
  assertMarker('clinical_case', detail.resource, name);
  if (detail.resource.status !== 'pending') throw new Error('El caso de examen E2E debe quedar pending');
  return detail.resource;
}

export async function createRegisteredQuestion(registry, text) {
  if (!String(text || '').startsWith(T5_PREFIX)) throw new Error('Pregunta sin prefijo E2E T5');
  const categoryId = await getStableCategoryId();
  const token = await getAdminToken();
  const res = await api(token, 'POST', '/questions', {
    question: {
      text,
      category_id: categoryId,
      answers_attributes: [
        { text: uniqueTag('Respuesta correcta'), is_correct: true, description: uniqueTag('Justificación') },
        { text: uniqueTag('Respuesta incorrecta'), is_correct: false, description: '' },
      ],
    },
  });
  if (res.status !== 201 || !res.data?.id || res.data.text !== text) {
    throw new Error(`No se pudo crear la pregunta E2E (HTTP ${res.status})`);
  }
  registry.register('question', res.data.id, text);
  return res.data;
}
