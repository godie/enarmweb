import { requireE2EEnv } from './env.js';
import { Tanda5WriteGuard, CREATE_FIELDS } from './tanda5-guard.js';

export const T5_WEB_URL = 'https://enarm.godieboy.com';
export const T5_API_URL = 'https://enarmapi.godieboy.com';
export const T5_CATEGORY_ID = 1;
export const T5_PREFIX = 'E2E T5 ';
const REQUEST_TIMEOUT_MS = 15000;
const RESPONSE_BODY_TIMEOUT_MS = 10000;
const CREATE_TIMEOUT_MS = 15000;

let adminSession = null;

export function isIsolatedEnv() {
  return process.env.E2E_ISOLATED_ENV === '1';
}

export function getT5ApiUrl() {
  if (isIsolatedEnv()) {
    const configured = process.env.E2E_T5_API_URL;
    if (!configured) throw new Error('Entorno aislado requiere E2E_T5_API_URL');
    return configured;
  }
  return T5_API_URL;
}

export function getT5WebUrl() {
  if (isIsolatedEnv()) {
    const configured = process.env.E2E_T5_WEB_URL;
    if (!configured) throw new Error('Entorno aislado requiere E2E_T5_WEB_URL');
    return configured;
  }
  return T5_WEB_URL;
}

export function assertExpectedEnvironment(webUrl, apiUrl) {
  if (!webUrl || !apiUrl) throw new Error('Entorno Tanda 5 sin UI/API configurados');
  const webOrigin = new URL(webUrl).origin;
  const apiOrigin = new URL(apiUrl).origin;
  if (isIsolatedEnv()) {
    if (webOrigin === new URL(T5_WEB_URL).origin || apiOrigin === new URL(T5_API_URL).origin) {
      throw new Error('E2E_ISOLATED_ENV no puede apuntar a producción');
    }
    return;
  }
  if (webOrigin !== new URL(T5_WEB_URL).origin || apiOrigin !== new URL(T5_API_URL).origin) {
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

async function requestJson(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let data = null;
    if (text.length > 0) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Respuesta JSON malformada (HTTP ${res.status})`);
      }
    }
    return { status: res.status, data };
  } catch (err) {
    if (err?.message?.startsWith('Respuesta JSON malformada')) throw err;
    const reason = err?.name === 'AbortError' ? 'timeout' : 'red';
    throw new Error(`Fetch ${options.method || 'GET'} falló (${reason})`);
  } finally {
    clearTimeout(timer);
  }
}

async function loginApi(emailVar, passwordVar) {
  const email = requireE2EEnv(emailVar);
  const password = requireE2EEnv(passwordVar);
  const res = await requestJson(`${getT5ApiUrl()}/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`Login API falló para ${emailVar} (HTTP ${res.status})`);
  if (!res.data?.token) throw new Error(`Login API sin token para ${emailVar}`);
  return res.data;
}

export async function loginAdminSession() {
  if (!adminSession) adminSession = await loginApi('E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD');
  return adminSession;
}

export async function getAdminToken() {
  const session = await loginAdminSession();
  return session.token;
}

export async function assertBackendHealthy(token) {
  const res = await api(token, 'GET', '/clinical_cases?page=1&per_page=1');
  if (res.status !== 200 || !res.data || !Array.isArray(res.data.clinical_cases)) {
    throw new Error(`Backend no saludable: GET /clinical_cases respondió HTTP ${res.status}; no se ejecutan escrituras`);
  }
  return true;
}

export async function api(token, method, path, body) {
  return requestJson(`${getT5ApiUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function publicApi(method, path, body) {
  return requestJson(`${getT5ApiUrl()}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function getStableCategoryId() {
  const res = await publicApi('GET', '/categories');
  if (res.status !== 200 || !Array.isArray(res.data)) throw new Error('Respuesta inválida GET /categories');
  const found = res.data.find((category) => Number(category.id) === T5_CATEGORY_ID);
  if (!found) throw new Error(`Categoría estable ${T5_CATEGORY_ID} no disponible`);
  return T5_CATEGORY_ID;
}

const TYPE_CONFIG = {
  user: { markerField: 'username', markerPrefix: /^e2e_t5_/i, getPath: (id) => `/users/${id}`, deletePath: (id) => `/users/${id}` },
  flashcard: { markerField: 'front', markerPrefix: /^E2E T5 /, getPath: (id) => `/flashcards/${id}`, deletePath: (id) => `/v2/admin/flashcards/${id}` },
  clinical_case: { markerField: 'name', markerPrefix: /^E2E T5 /, getPath: (id) => `/clinical_cases/${id}`, deletePath: (id) => `/clinical_cases/${id}` },
  exam: { markerField: 'name', markerPrefix: /^E2E T5 /, getPath: (id) => `/exams/${id}`, deletePath: (id) => `/exams/${id}` },
  achievement: { markerField: 'name', markerPrefix: /^E2E T5 /, listPath: '/achievements', deletePath: (id) => `/achievements/${id}` },
};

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
  return String(err?.message || 'error').replace(/Bearer\s+\S+/gi, '[redacted]').slice(0, 180);
}

export async function getResourceById(type, id) {
  const config = TYPE_CONFIG[type];
  if (!config) throw new Error(`Tipo de recurso no soportado: ${type}`);
  const token = await getAdminToken();
  if (config.listPath) {
    const res = await api(token, 'GET', config.listPath);
    if (res.status !== 200) throw new Error(`GET ${type}#${id} HTTP ${res.status}`);
    if (!Array.isArray(res.data)) throw new Error(`Respuesta inválida GET ${type}#${id}`);
    const resource = res.data.find((item) => Number(item.id) === Number(id)) || null;
    return { status: resource ? 200 : 404, resource };
  }
  const res = await api(token, 'GET', config.getPath(id));
  if (res.status === 404) return { status: 404, resource: null };
  if (res.status !== 200) throw new Error(`GET ${type}#${id} HTTP ${res.status}`);
  if (!res.data || Number(res.data.id) !== Number(id)) throw new Error(`Respuesta inválida GET ${type}#${id}`);
  return { status: 200, resource: res.data };
}

export async function verifyResourceMarker(type, id, marker) {
  const result = await getResourceById(type, id);
  if (result.status === 404) return { found: false };
  assertMarker(type, result.resource, marker);
  return { found: true, resource: result.resource };
}

async function readResponseTextWithTimeout(response, timeoutMs = RESPONSE_BODY_TIMEOUT_MS) {
  let timer;
  try {
    const result = await Promise.race([
      response.text().then((text) => ({ text })),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout leyendo cuerpo de respuesta')), timeoutMs);
      }),
    ]);
    return result.text;
  } finally {
    clearTimeout(timer);
  }
}

export class ResourceRegistry {
  constructor(options = {}) {
    this.guard = new Tanda5WriteGuard({
      apiOrigin: options.apiOrigin || new URL(getT5ApiUrl()).origin,
      allowPublishedFlashcards: Boolean(options.allowPublishedFlashcards),
      verifyMarker: (type, id, marker) => verifyResourceMarker(type, id, marker),
    });
    this.resources = new Map();
    this.pendingCreates = [];
    this.creationFailures = [];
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
    if (!config.markerPrefix.test(String(marker || ''))) throw new Error(`Marcador inválido para ${type}#${numericId}`);
    if (type === 'user' && !/^e2e_t5_/i.test(String(marker))) throw new Error(`Marcador inválido para user#${numericId}`);
    const entry = { type, id: numericId, marker, cleaned: false };
    this.resources.set(this.key(type, numericId), entry);
    return entry;
  }

  has(type, id) {
    return this.resources.has(this.key(type, id));
  }

  get(type, id) {
    return this.resources.get(this.key(type, id)) || null;
  }

  blockedMutations() {
    return this.guard.blocked;
  }

  assertNoBlockedMutations() {
    if (this.guard.blocked.length > 0) {
      const summary = this.guard.blocked
        .map((item) => `${item.method} ${item.type}${item.id ? `#${item.id}` : ''} (${item.reason})`)
        .join(', ');
      throw new Error(`Mutaciones bloqueadas: ${summary}`);
    }
  }

  async installGuard(context) {
    await this.guard.install(context);
    context.on('response', (response) => {
      this.handleCreateResponse(response).catch(() => {});
    });
  }

  expectCreate({ type, marker, origin, pathname, expectedQuestionIds }) {
    const item = this.guard.expectCreate({ type, marker, origin, pathname, expectedQuestionIds });
    let resolvePromise;
    let rejectPromise;
    const promise = new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });
    promise.catch(() => {});
    const record = { item, settled: false, promise };
    const timer = setTimeout(() => {
      if (record.settled) return;
      record.settled = true;
      this.creationFailures.push(`${type}: timeout esperando respuesta del alta`);
      rejectPromise(new Error(`Alta ${type} sin respuesta (timeout)`));
    }, CREATE_TIMEOUT_MS);
    record.resolve = (entry) => {
      if (record.settled) return;
      record.settled = true;
      clearTimeout(timer);
      resolvePromise(entry);
    };
    record.reject = (err) => {
      if (record.settled) return;
      record.settled = true;
      clearTimeout(timer);
      this.creationFailures.push(`${item.type}: ${safeReason(err)}`);
      rejectPromise(err);
    };
    item.pendingRecord = record;
    this.pendingCreates.push(record);
    return promise;
  }

  async handleCreateResponse(response) {
    if (response.request().method() !== 'POST') return;
    const url = new URL(response.url());
    const item = this.guard.expectedCreates.find(
      (candidate) => candidate.authorized
        && !candidate.responseHandled
        && candidate.origin === url.origin
        && candidate.pathname === url.pathname
    );
    if (!item || !item.pendingRecord) return;
    item.responseHandled = true;
    const record = item.pendingRecord;
    try {
      const text = await readResponseTextWithTimeout(response);
      let body = null;
      if (text.length > 0) {
        try {
          body = JSON.parse(text);
        } catch {
          throw new Error('respuesta de alta JSON malformada');
        }
      }
      if (![200, 201].includes(response.status())) throw new Error(`HTTP ${response.status()}`);
      if (!body || !body.id) throw new Error('respuesta de alta sin ID');
      const config = CREATE_FIELDS[item.type];
      const actual = body[config.markerField];
      if (actual !== item.marker || !config.markerPrefix.test(String(actual || ''))) {
        throw new Error('respuesta de alta con marcador inesperado');
      }
      const entry = this.register(item.type, body.id, item.marker);
      record.resolve(entry);
    } catch (err) {
      record.reject(err);
    }
  }

  async waitForPendingCreates() {
    if (this.pendingCreates.length === 0) return;
    await Promise.allSettled(this.pendingCreates.map((record) => record.promise));
  }

  authorizeMutation({ method, type, id, marker }) {
    this.guard.expectMutation({ method, type, id, marker });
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
    assertMarker(entry.type, before.resource, entry.marker);
    const token = await getAdminToken();
    const res = await api(token, 'DELETE', TYPE_CONFIG[entry.type].deletePath(entry.id));
    if (![200, 204, 404].includes(res.status)) throw new Error(`DELETE HTTP ${res.status}`);
    const after = await getResourceById(entry.type, entry.id);
    if (after.status !== 404) throw new Error(`sigue existiendo tras DELETE (HTTP ${after.status})`);
  }

  async cleanupAndAssert() {
    await this.waitForPendingCreates();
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
    let blockedMessage = null;
    try {
      this.assertNoBlockedMutations();
    } catch (err) {
      blockedMessage = err.message;
    }
    const problems = [];
    if (this.creationFailures.length > 0) {
      problems.push(`Altas sin registro seguro: ${this.creationFailures.join(' | ')}`);
    }
    if (this.cleanupFailures.length > 0) {
      problems.push(`Limpieza Tanda 5 incompleta: ${this.cleanupFailures.join(' | ')}`);
    }
    if (blockedMessage) problems.push(blockedMessage);
    if (problems.length > 0) throw new Error(problems.join(' | '));
  }
}
