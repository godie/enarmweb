import { requireE2EEnv } from './env.js';

export const T5_API = 'https://enarmapi.godieboy.com';

let adminToken = null;
let playerToken = null;

export function uniqueTag(label) {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `E2E T5 ${label} ${stamp}`;
}

export function uniqueEmail() {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e.t5.${stamp}@e2e.test`;
}

export function uniqueUsername() {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e_t5_${stamp}`;
}

function assertT5Name(value, kind) {
  if (!String(value || '').startsWith('E2E T5 ')) {
    throw new Error(`Limpieza bloqueada: ${kind} sin prefijo E2E T5`);
  }
}

function assertT5Email(value) {
  if (!/^e2e\.t5\./i.test(String(value || ''))) {
    throw new Error('Limpieza bloqueada: email sin prefijo e2e.t5');
  }
}

async function loginApi(emailVar, passwordVar) {
  const email = requireE2EEnv(emailVar);
  const password = requireE2EEnv(passwordVar);
  const res = await fetch(`${T5_API}/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login API falló para ${emailVar} (HTTP ${res.status})`);
  return res.json();
}

export async function getAdminToken() {
  if (!adminToken) {
    const data = await loginApi('E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD');
    adminToken = data.token;
  }
  return adminToken;
}

export async function getPlayerToken() {
  if (!playerToken) {
    const data = await loginApi('E2E_PLAYER_EMAIL', 'E2E_PLAYER_PASSWORD');
    playerToken = data.token;
  }
  return playerToken;
}

export async function api(token, method, path, body) {
  const res = await fetch(`${T5_API}${path}`, {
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
  const res = await fetch(`${T5_API}${path}`, {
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

export async function getFirstCategoryId() {
  const res = await publicApi('GET', '/categories');
  const categories = Array.isArray(res.data) ? res.data : [];
  if (!categories.length) throw new Error('No hay categorías disponibles');
  return categories[0].id;
}

export async function findUserByEmail(email) {
  const token = await getAdminToken();
  const res = await api(token, 'GET', `/users?q=${encodeURIComponent(email)}&page=1&per_page=50`);
  const users = Array.isArray(res.data) ? res.data : (res.data?.users || []);
  return users.find((u) => String(u.email || '').toLowerCase() === String(email).toLowerCase()) || null;
}

export async function cleanupUserByEmail(email) {
  assertT5Email(email);
  const token = await getAdminToken();
  const user = await findUserByEmail(email);
  if (!user) return;
  if (!/^e2e\.t5\./i.test(String(user.email || ''))) {
    throw new Error('Limpieza bloqueada: usuario encontrado sin prefijo e2e.t5');
  }
  await api(token, 'DELETE', `/users/${user.id}`);
}

export async function findFlashcardByFront(front) {
  assertT5Name(front, 'flashcard');
  const token = await getAdminToken();
  const res = await api(token, 'GET', '/flashcards');
  const cards = Array.isArray(res.data) ? res.data : [];
  return cards.find((card) => card.front === front) || null;
}

export async function cleanupFlashcardByFront(front) {
  assertT5Name(front, 'flashcard');
  const card = await findFlashcardByFront(front);
  if (!card) return;
  if (!String(card.front || '').startsWith('E2E T5 ')) {
    throw new Error('Limpieza bloqueada: flashcard encontrada sin prefijo E2E T5');
  }
  const token = await getAdminToken();
  await api(token, 'DELETE', `/v2/admin/flashcards/${card.id}`);
}

export async function findCaseByName(name) {
  assertT5Name(name, 'caso');
  const token = await getAdminToken();
  for (let page = 1; page <= 5; page += 1) {
    const res = await api(token, 'GET', `/clinical_cases?page=${page}&per_page=100&q=${encodeURIComponent(name)}`);
    const cases = Array.isArray(res.data?.clinical_cases) ? res.data.clinical_cases : [];
    const found = cases.find((c) => c.name === name);
    if (found) return found;
    const perPage = Number(res.data?.per_page) || 100;
    const total = Number(res.data?.total_entries) || 0;
    if (page * perPage >= total) break;
  }
  return null;
}

export async function deleteCaseByIdIfE2E(id, expectedName) {
  assertT5Name(expectedName, 'caso');
  const token = await getAdminToken();
  const detail = await api(token, 'GET', `/clinical_cases/${id}`);
  if (detail.status !== 200) return;
  if (detail.data?.name !== expectedName || !String(detail.data?.name || '').startsWith('E2E T5 ')) {
    throw new Error('Limpieza bloqueada: el caso no coincide con el nombre E2E T5');
  }
  await api(token, 'DELETE', `/clinical_cases/${id}`);
}

export async function cleanupCaseByName(name) {
  assertT5Name(name, 'caso');
  const found = await findCaseByName(name);
  if (!found) return;
  await deleteCaseByIdIfE2E(found.id, name);
}

export async function createPendingCase(name, description) {
  assertT5Name(name, 'caso pendiente');
  if (!String(description || '').startsWith('E2E T5 ')) {
    throw new Error('El caso pendiente debe llevar prefijo E2E T5 en la descripción');
  }
  const token = await getPlayerToken();
  const categoryId = await getFirstCategoryId();
  const res = await api(token, 'POST', '/clinical_cases', {
    clinical_case: {
      name,
      description,
      category_id: categoryId,
      questions_attributes: [
        {
          text: `E2E T5 Pregunta ${name}`,
          answers_attributes: [
            { text: `E2E T5 Opción correcta ${name}`, is_correct: true },
            { text: `E2E T5 Opción incorrecta ${name}`, is_correct: false },
          ],
        },
      ],
    },
  });
  if (res.status !== 201 || !res.data?.id) {
    throw new Error(`No se pudo crear el caso pendiente E2E (HTTP ${res.status})`);
  }
  if (!String(res.data.name || '').startsWith('E2E T5 ')) {
    throw new Error('El caso pendiente creado no lleva prefijo E2E T5');
  }
  return res.data;
}

export async function cleanupExamByName(name) {
  assertT5Name(name, 'examen');
  const token = await getAdminToken();
  const res = await api(token, 'GET', '/exams');
  const exams = Array.isArray(res.data) ? res.data : [];
  const found = exams.find((exam) => exam.name === name);
  if (!found) return;
  if (!String(found.name || '').startsWith('E2E T5 ')) {
    throw new Error('Limpieza bloqueada: examen encontrado sin prefijo E2E T5');
  }
  await api(token, 'DELETE', `/exams/${found.id}`);
}

export async function cleanupAchievementByName(name) {
  assertT5Name(name, 'logro');
  const token = await getAdminToken();
  const res = await api(token, 'GET', '/achievements');
  const achievements = Array.isArray(res.data) ? res.data : [];
  const found = achievements.find((a) => a.name === name);
  if (!found) return;
  if (!String(found.name || '').startsWith('E2E T5 ')) {
    throw new Error('Limpieza bloqueada: logro encontrado sin prefijo E2E T5');
  }
  await api(token, 'DELETE', `/achievements/${found.id}`);
}
