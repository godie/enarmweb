# Tareas Backend para ENARM V2

Este archivo detalla los endpoints, payloads y respuestas esperadas necesarios para soportar las nuevas funcionalidades de la versión 2.

> Última verificación: 11 dic 2026, contra `enarmapi` @ `1542175` (main).
> El estado de cada ítem se confirmó leyendo `config/routes.rb`, los controladores y el `Gemfile` del backend.

## COMPLETADOS

### 1. National Leaderboard (`GET /v2/leaderboard/national`) — ✅ implementado
Soporta el ranking global de usuarios. `V2LeaderboardController#national`.

### 2. Image Bank (`GET /v2/images/bank`) — ✅ implementado
Galería de imágenes médicas con filtrado (por `category` y `search`). `V2ImagesController#bank`.

### 3. Flashcard Study (`GET /v2/flashcards/review` & `POST /v2/flashcards/review/:id/answer`) — ✅ implementado
Motor de repaso SRS. `V2FlashcardsController#review` / `#answer`.

### 4. Knowledge Base (`GET /v2/knowledge-base`) — ✅ implementado
Base de datos de temas y artículos (filtro por `topic` y `search`). `V2KnowledgeBaseController#index`.

### 5. Error Review (`GET /v2/errors/summary`) — ✅ implementado
Resumen de errores y especialidades más falladas. `V2ErrorsController#summary`.

### 6. Public Profile (`GET /v2/users/:id/public-profile`) — ✅ implementado
Backend: `V2UsersController#public_profile`. Devuelve `{ id, nickname, name, specialty, verified, avatar, stats: { totalPoints, casesSolved, accuracy }, achievements: [...] }`.
Frontend alineado: `UserService.getPublicProfile` usa `v2/users/${userId}/public-profile`.

### 7. Checkout (`POST /v2/payments/create-checkout-session`) — ✅ implementado (Stripe)
Backend: `V2PaymentsController#create_checkout_session` crea la sesión de checkout en Stripe y
devuelve `{ url, session_id }`. Stripe en México cobra tarjetas mexicanas (Visa/Mastercard/Amex)
en MXN. El monto lo define el servidor; el frontend solo manda `planId`.
También existe `POST /v2/payments/webhook` para recibir los eventos de Stripe.
Frontend alineado: `PaymentService.createCheckoutSession` usa `v2/payments/create-checkout-session`
y `V2Checkout` redirige con `window.location.href = response.data.url`.
Pendiente de configuración: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` y `APP_URL` en el backend.

### 8. Admin Endpoints (Base) — ✅ implementado
- Listado de usuarios (`GET /users`, admin): ✅ `UsersController#index`.
- Estadísticas globales (`GET /v2/admin/stats`): ✅ `V2AdminController#stats` devuelve `totalUsers`, `activeUsersToday`, `newSubscriptions`, `revenueToday`.
- Logs / configuraciones globales: ❌ siguen sin implementarse (no los consume el frontend V2).

> Convención unificada (issue enarmapi#129): todo endpoint V2 nuevo vive bajo `/v2/`.

## PENDIENTES / NUEVOS — ahora implementados en el backend

### 1. Coupon Center — ✅ implementado
**Endpoint:** `GET /v2/coupons/me`
**Respuesta real:** `{ active: [...], used: [...] }`; cada cupón: `{ id, code, description, expiration_date, coupon_type, used, expired }`.

### 2. Flashcard Creation — ✅ implementado
**Endpoint:** `POST /v2/flashcards`
**Payload:** `{ front, back, specialtyId, tags }` (el backend mapea `specialtyId` → `category_id` y asocia la tarjeta al usuario).

### 3. AI Flashcard Generator — ✅ implementado (contrato acordado, opción b)
**Endpoint:** `POST /v2/ai/generate-flashcards`
**Payload:** `{ topic, count, difficulty, save }`
**Contrato (b):** el backend **guarda** las flashcards (`status: "waiting_approval"`), las asocia
al usuario y devuelve las ya guardadas. **El frontend ya no las vuelve a guardar**, así que
`V2AIFlashcardGenerator` solo las muestra y ya no llama a `POST /v2/flashcards` (se duplicaban).
Con `save: false` el backend devuelve sugerencias sin persistir: eso es lo que usa
`V2FlashcardCreator`, donde el usuario edita la sugerencia antes de guardarla desde el formulario.
**Rol:** cualquier usuario autenticado (ya no exige admin).

---

## Resumen

- Implementados y coincidentes con el frontend: leaderboard, images, flashcards (review/answer/create), knowledge-base, errors, coupons, AI generator*.
- **Rutas unificadas bajo `/v2/`**: public-profile y admin/stats implementados; checkout con ruta lista y proveedor pendiente (#126).
- **Por aclarar:** contrato del AI Flashcard Generator (guarda vs. sugiere).

*El AI generator tiene diferencias de contrato (admin + guarda en vez de sugerir).
