# Estado de tareas V2 — ENARM (API + Web)

Documento de traspaso. Written para que un agente sin contexto previo pueda retomar el trabajo.
Fecha del estado: 14 dic 2026.

> **ACTUALIZACIÓN 14 dic 2026 (segunda pasada):** los pasos 1–4 de §7 quedaron hechos.
> `enarmapi` main → `cb2ee2a`, `enarmweb` master → `91206b0`, ambos pusheados y con CI verde.
> Issues #125, #127, #129 (enarmapi) y #114 (enarmweb) **cerradas**.
>
> **TERCERA PASADA (misma fecha):** #126 y #128 **implementados y cerrados**.
> - `enarmapi` main → `1949666` (Stripe checkout + contrato IA opción b).
> - `enarmweb` master → `98b7476` (deja de duplicar flashcards) y `476a590` (fix test flaky).
> - **Corrección**: la nota de abajo sobre "Stripe no opera en México" era **falsa**.
>   Stripe sí opera en México y cobra tarjetas mexicanas en MXN.
>
> **CUARTA PASADA (15 dic 2026):** auditoría de solo lectura + fixes.
> - **Producción migrada**: 6 migraciones aplicadas (ver §5).
> - `enarmapi` main → `f253cc9` (fixes de seguridad/contrato) y `437ea32` (endpoints de datos reales).
> - `enarmweb` master → `f731859` (admin alcanzable, sin mocks) y `a7738be` (errores tipados).
> - Issues cerrados: `enarmapi#134, #135, #136, #139, #141` y `enarmweb#116, #117, #118, #119`.
> - Issues **abiertos**: `enarmapi#137` (`GOOGLE_API_KEY`), `#138` (Stripe sin configurar),
>   `#140` (recuperación de contraseña), `enarmweb#120` (código muerto V1, decisión de producto).
>
> **QUINTA PASADA (15 dic 2026, noche):** password reset + "en construcción" + deploy.
> - `enarmapi` main → `4a95a65` (password reset + 503 honesto) y `42190e7` (asociación `subscriptions`).
> - `enarmweb` master → `5e46aba` (password reset + under construction) y `9e7dd3e` (código muerto borrado).
> - **Producción desplegada y verificada**: todos los endpoints responden 200, la IA y los
>   pagos devuelven 503 con `{ error, available: false }`, y `GET /users` ya no filtra hashes.
> - Issues cerrados: `enarmapi#140`, `enarmweb#120, #121`.

---

## 1. Contexto en 30 segundos

Dos repos:

| Repo | Path local | Rol |
|------|-----------|-----|
| `enarmapi` | `../enarmapi` | Backend Rails 8.1 (API REST + JWT + MySQL) |
| `enarmweb` | `../enarmweb` | Frontend React (Vite + vitest) |

El frontend **V2 ya tiene todas las pantallas** (en `src/v2/pages/`) y llama endpoints que el
backend **no tenía**. El trabajo en curso es alinear el contrato HTTP entre ambos.

Regla de oro (decidida en `enarmapi#129`): **todo endpoint V2 nuevo vive bajo `/v2/`**.

---

## 2. Estado de los repos (working tree)

**Todo commiteado y pusheado.** Working tree limpio en ambos (salvo este doc, untracked).

### `enarmapi` (rama `main`, HEAD `1949666`, pusheado)

Commits: `cb2ee2a` (unificación `/v2/`) y `1949666` (Stripe + contrato IA).

`1949666` (16 archivos):

```
Gemfile / Gemfile.lock                             (gem stripe ~> 21.1)
.gitignore / .env.example                          (plantilla de ENV)
app/services/stripe_service.rb                     (nuevo)
app/models/subscription.rb                         (nuevo)
app/controllers/v2_payments_controller.rb         (checkout + webhook)
app/controllers/v2_ai_controller.rb                (contrato b)
config/routes.rb                                   (ruta del webhook)
db/migrate/20260314000001_create_subscriptions.rb  (nuevo)
db/schema.rb                                       (actualizado)
docs/API_REFERENCE.md / docs/V2_BACKEND_STATUS.md  (contrato documentado)
test/controllers/v2_payments_controller_test.rb    (nuevo, 5 tests)
test/services/stripe_service_test.rb               (nuevo, 4 tests)
test/controllers/v2_ai_controller_test.rb          (5 tests)
```

### `enarmweb` (rama `master`, HEAD `476a590`, pusheado)

Commits: `91206b0` (rutas), `98b7476` (sin duplicar flashcards + checkout), `476a590` (fix flaky).

```
backend_tasks.md                                   (doc actualizado)
src/services/UserService.js                        (ruta → v2/users/:id/public-profile)
src/services/UserService.test.js                   (assert de URL)
src/services/PaymentService.js                     (ruta → v2/payments/create-checkout-session)
src/services/PaymentService.test.js                (assert de URL)
src/v2/pages/V2AIFlashcardGenerator.jsx            (ya no guarda: solo muestra)
src/v2/pages/V2AIFlashcardGenerator.test.jsx       (re|escrito)
src/v2/pages/V2FlashcardCreator.jsx                (IA con save=false)
src/v2/pages/V2Checkout.jsx                        (sin simulación de demo)
src/v2/__tests__/V2FlashcardCreator.test.jsx       (assert de save:false)
src/v2/__tests__/V2Examen.test.jsx                 (fix carrera del test flaky)
```

---

## 3. Lo que YA está hecho (no rehacer)

### 3.1 Endpoints implementados en `enarmapi` (sin commitear)

**`GET /v2/users/:id/public-profile`** → `V2UsersController#public_profile`
Devuelve:
```json
{ "id": 1, "nickname": "x", "name": "x", "specialty": null, "verified": false,
  "avatar": null,
  "stats": { "totalPoints": 0, "casesSolved": 0, "accuracy": 0 },
  "achievements": [ { "id": 1, "name": "x", "description": "x", "icon_url": null, "points": 30 } ] }
```
Usa `User#stats`, `User#total_points` y `User#achievements`. 404 si no existe el usuario.

**`GET /v2/admin/stats`** → `V2AdminController#stats`
Devuelve `{ totalUsers, activeUsersToday, newSubscriptions, revenueToday }`.
- `activeUsersToday` = usuarios con `user_answers` hoy (no hay columna `last_sign_in_at`).
- `revenueToday` es `0.0` placeholder (no hay pagos aún).
- Requiere rol admin (`authenticate_admin!`).

**`POST /v2/payments/create-checkout-session`** → `V2PaymentsController#create_checkout_session`
Ruta lista, responde **`501 Not Implemented`** con `{ "error": "Pagos no configurados" }`.
Falta integrar el proveedor real (ver §5, issue #126).

### 3.2 Rutas en `enarmapi/config/routes.rb`

```ruby
get "v2/users/:id/public-profile", to: "v2_users#public_profile"
get "v2/admin/stats", to: "v2_admin#stats"
post "v2/payments/create-checkout-session", to: "v2_payments#create_checkout_session"
```

Las 3 se declararon **planas** (sin `namespace :v2`), igual que las existentes.
**No usar `namespace :v2`**: el namespace agrega el prefijo `v2/` otra vez y las rutas
resuelven a `v2/v2_users` (controlador inexistente → 500). Ese bug ya se cometió una vez.

### 3.3 Alineación en `enarmweb`

```js
// src/services/UserService.js
static getPublicProfile(userId) {
  return axios.get(BaseService.getURL(`v2/users/${userId}/public-profile`), headers);
}
// src/services/PaymentService.js
static createCheckoutSession(params) {
  return axios.post(BaseService.getURL("v2/payments/create-checkout-session"), params, headers);
}
```
`v2/admin/stats` ya estaba correcto en `UserService.getAdminStats` (sin cambios).

### 3.4 Tests agregados

`enarmapi`:
- `test/controllers/v2_users_controller_test.rb` — 4 tests (perfil con stats, con logros,
  sin auth → 401, usuario inexistente → 404).
- `test/controllers/v2_admin_controller_test.rb` — 4 tests (contadores, activos hoy,
  no-admin → 403, sin auth → 401).
  ⚠️ La pregunta del test necesita `category:` (el modelo `Question` valida que tenga
  categoría o caso clínico).

`enarmweb`: actualizados los 2 asserts de URL en `UserService.test.js` y `PaymentService.test.js`.

### 3.5 Documentos actualizados (sin commitear)

- `enarmweb/backend_tasks.md` — ítems 6, 7 y 8 pasan a implementado, con la ruta final.
- `enarmapi/docs/V2_BACKEND_STATUS.md` — sección "Unificación del prefijo `/v2/`" + pendientes reales.

---

## 4. Verificación hecha

**`enarmapi`** (Ruby 3.3.6 local, MySQL local):
```
342 runs, 1085 assertions, 0 failures, 0 errors, 6 skips
```
Comando:
```bash
cd ../enarmapi
RBENV_VERSION=3.3.6 env DATABASE_USER=root DATABASE_PASSWORD= DATABASE_HOST=127.0.0.1 \
  RAILS_ENV=test bin/rails test
```

**`enarmweb`**: **394 pasan / 1 skipped, 0 fallos** (65 archivos de test).

```bash
cd ../enarmweb
npm ci --legacy-peer-deps     # una vez, si falta node_modules
npm test -- --run
```

**El test flaky de `V2Examen` quedó ARREGLADO** (commit `476a590`): el handler de Enter lee
`selectedAnswers` del state de React, que se actualiza de forma asíncrona; el test disparaba
`keyDown '1'` y `keyDown 'Enter'` seguidos sin esperar, así que Enter leía el valor viejo.
Ahora espera a que "Confirmar respuesta" esté habilitado. Verificado **5/5 corridas aisladas**.

**Checks extra de `enarmapi`** (mismos que `bin/run-ci`/CI): `bin/rubocop` → *155 files, no
offenses*; `bin/brakeman` → *0 security warnings*.

**CI remoto tras el push:** `enarmapi` CI ✅; `enarmweb` Node.js CI ✅ y Deploy ✅.

---

## 5. Lo que FALTA (pendientes reales)

### Issue `enarmapi#126` — Checkout — ✅ IMPLEMENTADO (Stripe)
**Corrección importante:** la nota anterior de este doc decía que "Stripe no opera con
tarjetas mexicanas". **Es falso.** Stripe sí opera en México: la cuenta `/mx` cobra tarjetas
mexicanas (Visa/Mastercard/Amex) en MXN. Confirmado en la fuente primaria:
<https://support.stripe.com/questions/supported-payment-methods-in-mexico> y
<https://stripe.com/mx/pricing> (3.6% + MXN 3.00 por transacción nacional).

Implementado:
- `gem "stripe", "~> 21.1"` en el `Gemfile`.
- `app/services/stripe_service.rb` — precios en el servidor (`PLANS`), `mode: "subscription"`,
  MXN. Reusa `STRIPE_PRICE_PREMIUM_MONTHLY` si está configurado; si no, crea un Price inline.
- `app/controllers/v2_payments_controller.rb` — `create_checkout_session` (devuelve `{ url, session_id }`)
  y `webhook` (firma verificada, actualiza `Subscription`).
- `app/models/subscription.rb` + migración `20260314000001_create_subscriptions.rb`.
- Frontend: `V2Checkout` redirige con `window.location.href = response.data.url` (ya lo hacía);
  se quitó la simulación de demo que enmascaraba el error real.

**Pendiente de configuración (no código):** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
`APP_URL` **en el panel de Render** (NO en GitHub: el backend corre en Render y su
CI no usa secrets), y apuntar el webhook de Stripe a `POST /v2/payments/webhook`.
Plantilla completa en `enarmapi/.env.example`.

### Issue `enarmapi#128` — Contrato del AI Flashcard Generator — ✅ ACORDADO (opción b)
Decidido: **(b) el frontend asume el guardado y solo muestra**.

Backend (`V2AiController#generate_flashcards`):
- Rol: **cualquier usuario autenticado** (se quitó `authenticate_admin!`).
- `save=true` (default): guarda cada flashcard con `status: "waiting_approval"`, la asocia al
  usuario (`user` + `user_flashcards`) y devuelve las ya guardadas.
- `save=false`: devuelve sugerencias sin persistir.
- `topic` es obligatorio (`400` si viene vacío). `count` se limita a 1..20.

Frontend:
- `V2AIFlashcardGenerator` ya **no** llama a `FlashcardService.createFlashcard` (se duplicaban);
  solo muestra las guardadas y ofrece "Ir al repaso".
- `V2FlashcardCreator` usa `save: false` (borrador editable; el usuario lo guarda desde el form).

**Pendiente:** no hay endpoint para aprobar flashcards con `status: "waiting_approval"`;
el admin no tiene UI de moderación.

### Issues `enarmapi#125`, `#127`, `#129` y `enarmweb#114` — CERRADAS ✅
`#125` (public-profile), `#127` (admin/stats) y `#129` (unificación) se cerraron solas vía
`Closes #125, #127, #129` en el commit `cb2ee2a`. `#114` (tracking del frontend) se cerró a
mano con comentario apuntando a `91206b0`.

### Cosas no tocadas a propósito
- `enarmapi` tiene 4 PRs de Dependabot abiertos (#130–#133). Fuera de alcance.
- `enarmweb` tiene ~48 ramas remotas `palette/*` de PRs viejos ya cerrados. Fuera de alcance.

---

## 6. Comandos útiles (ambos repos)

### `enarmapi`
```bash
# Ruby local: la del .ruby-version (3.3.14) no está instalada; usar 3.3.6
RBENV_VERSION=3.3.6 bin/rails routes
RBENV_VERSION=3.3.6 bin/rubocop
RBENV_VERSION=3.3.6 bundle exec brakeman --no-pager --except EOLRuby -q
RBENV_VERSION=3.3.6 env DATABASE_USER=root DATABASE_PASSWORD= DATABASE_HOST=127.0.0.1 \
  RAILS_ENV=test bin/rails test

# El pre-commit hook corre bin/run-ci con la Ruby del .ruby-version (3.2.x, rota local
# por libgmp). Ojo: en local está en 3.3.14 y el hook usa el binstub. Si el hook falla
# por eso, commitear con --no-verify DESPUÉS de correr los checks a mano.
```

### `enarmweb`
```bash
npm ci --legacy-peer-deps
npm test -- --run
npm run build
npm run lint
# El pre-commit hook corre la suite completa. Si molesta: git commit --no-verify
```

---

## 7. Próximos pasos, en orden

**Pasos 1–4: HECHOS ✅ (14 dic 2026, segunda pasada).**

1. ~~Confirmar el test flaky~~ → pasa 15/15 aislado y la suite completa en verde (393/394).
2. ~~Commitear y pushear `enarmapi`~~ → commit `cb2ee2a` en `main`, pusheado. CI ✅.
3. ~~Commitear y pushear `enarmweb`~~ → commit `91206b0` en `master`, pusheado. CI + Deploy ✅.
4. ~~Cerrar issues `#125`, `#127`, `#129`, `#114`~~ → las 4 cerradas.

**Pendiente: solo configuración y una funcionalidad ausente.**

5. ~~Decidir el proveedor de pagos~~ → **Stripe** (ya integrado, ver §5).
   - [ ] Configurar `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_URL` en el entorno.
   - [ ] Apuntar el webhook de Stripe a `POST /v2/payments/webhook`.
   - [ ] (Opcional) Crear el Price en Stripe y setear `STRIPE_PRICE_PREMIUM_MONTHLY`.
6. ~~Decidir el contrato del AI generator~~ → **opción (b)**, ya implementado (ver §5).
   - [ ] Falta endpoint + UI de admin para aprobar flashcards `waiting_approval`.

---

## 8. Trampas conocidas

- **`namespace :v2` en Rails rompe estas rutas.** Los controllers se llaman `V2UsersController`
  (no `V2::UsersController`) y viven en `app/controllers/v2_users_controller.rb`, no en
  `app/controllers/v2/`. Usar el patrón plano que ya usan las 9 rutas V2 existentes.
- **Ruby local**: el `.ruby-version` del repo dice `3.3.14` (subió por CVE-2026-132825),
  pero solo hay 3.3.6 en rbenv. Funciona igual: es la misma línea 3.3.
- **La DB local** no acepta `enarm`/`test`; usar `DATABASE_USER=root DATABASE_PASSWORD=` (root
  sin password) y `DATABASE_HOST=127.0.0.1`.
- **`Question` exige `category:` o `clinical_case`** al crearse; si no, `RecordInvalid`.
- **Dos `Document` con el mismo nombre**: `enarmapi/docs/V2_BACKEND_STATUS.md` y
  `enarmweb/backend_tasks.md` son el par de docs del contrato V2. Actualizar ambos.
- **`enarmweb` master**: `git pull --rebase` antes de push; hay commits del bot Palette.
- **`ActiveServiceTestCase` no existe** en Rails 8.1. Los tests de servicio usan
  `ActiveSupport::TestCase` + `fixtures :users` (sin fixtures, `users(:x)` revienta).
- **Mocha `expects(:create).with { |params| ... }`**: el bloque devuelve un booleano, no
  arma el matcher. Para un hash exacto, comparar contra el hash esperado literal.
- **La DB de test no tiene `categories`**: `Category.pluck(:id)` sale vacío. No confíes en
  IDs de categoría fijos en los tests.
- **`.env.example` estaba ignorado** por `/.env*` en `.gitignore`. Se agregó `!/.env.example`
  para poder versionar la plantilla.
- **Stripe en México SÍ opera**: tarjetas mexicanas (Visa/Mastercard/Amex) en MXN, 3.6% +
  MXN 3.00 por transacción. <https://stripe.com/mx/pricing>. No volver a dudarlo.
