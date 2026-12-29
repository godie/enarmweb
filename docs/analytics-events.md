# Eventos de producto (PostHog)

Los eventos explícitos pasan siempre por `src/services/analytics.js` (`captureEvent`) mediante los helpers de `src/services/analyticsEvents.js`. No se usa autocapture, grabación de sesiones ni envío directo al SDK. Sin consentimiento explícito (`enarm_analytics_consent = accepted`) o sin `VITE_POSTHOG_KEY` / `VITE_POSTHOG_HOST`, no se envía nada.

## Catálogo de eventos

| Evento | Propiedades | Cuándo se emite | Origen |
| --- | --- | --- | --- |
| `login_completed` | `method`: `email` \| `unknown` | Inicio de sesión exitoso por correo | `V2Login` |
| `signup_completed` | `method`: `email` \| `unknown` | Registro exitoso por correo | `V2Signup` |
| `google_auth_completed` | `screen`: `login` \| `signup` \| `unknown` | Autenticación con Google completada; `screen` es la pantalla de origen, no confirma creación de cuenta | `useGoogleAuth` |
| `onboarding_completed` | `destination`: `practice` \| `dashboard`; `has_priority_specialty`: boolean; `has_exam_year`: boolean | Preferencias guardadas al terminar el onboarding | `V2Onboarding` |
| `practice_answer_submitted` | `mode`: `aprendizaje` \| `simulacro`; `is_correct`: boolean | Respuesta de práctica calificada por el servidor | `V2Examen` |
| `practice_session_completed` | `mode`: `aprendizaje` \| `simulacro`; `total_questions`: número; `correct_answers`: número; `time_elapsed_seconds`: número | Al terminar una sesión de práctica o caso en modo simulacro | `V2Examen` |
| `mock_exam_completed` | `total_questions`: número; `score`: número; `max_score`: número; `time_elapsed_seconds`: número | Simulacro completado correctamente en el servidor | `V2MockExamSession` |
| `flashcard_reviewed` | `quality`: número (1, 3, 4 o 5); `rating`: `again` \| `hard` \| `good` \| `easy`; `is_last_card`: boolean | El usuario califica una flashcard en el repaso | `V2FlashcardStudy` |
| `flashcard_created` | sin propiedades | Flashcard creada manualmente | `V2FlashcardCreator` |
| `flashcards_ai_generated` | `mode`: `draft` \| `batch`; `requested_count`: número; `result_count`: número | Generación con IA completada (borrador o lote) | `V2FlashcardCreator` |

Valores inválidos se normalizan a un fallback documentado: `method`/`screen` → `unknown`; `destination` → `dashboard`; `mode` de práctica → `aprendizaje`; `mode` de IA → `draft`; `rating` → `again`. Cada ayuda usa su propia allowlist, así que un modo de IA no es válido en práctica ni viceversa.

## Privacidad

- **Nunca** enviar respuestas de examen, opciones elegidas/correctas, texto de preguntas, casos clínicos, explicaciones, perlas, anverso/reverso de flashcards, temas o prompts de IA, notas, mensajes, nombres, correos, usuarios, contraseñas, tokens, teléfonos, IDs de contenido ni URLs con query/hash.
- Las propiedades son una lista cerrada de primitivas (booleanos, números y etiquetas controladas). Se permiten métricas derivadas y normalizadas de la API donde el catálogo las enumera (conteos, puntaje máximo, tiempo); no se envían valores crudos no autorizados, texto libre, objetos anidados ni datos de cuenta o contenido.
- La identificación de usuario se limita a `identifyUser` con ID numérico positivo; los eventos no incluyen `user_id`, nombre ni correo.
- `src/services/analytics.js` aplica `sanitizeProperties`, bloquea claves sensibles/URLs/campañas y descarta strings con correo o de más de 200 caracteres. Es una red de seguridad, no un permiso para pasar datos sensibles.
- Los tests y E2E mantienen la analítica deshabilitada; en `MODE=test` `captureEvent` es no-op.

## Checklist para nuevos eventos

1. Usar un helper en `src/services/analyticsEvents.js` que llame a `captureEvent`; no importar `posthog-js` ni usar `captureEvent` con payloads ad hoc desde componentes.
2. Definir nombre `snake_case` y propiedades allow-list en este documento antes de instrumentar.
3. Verificar que el evento no lleve respuestas, contenido clínico, mensajes, texto libre ni datos personales descritos arriba.
4. Añadir o actualizar pruebas en `src/services/analyticsEvents.test.js` para el nombre y las propiedades exactas.
5. Ejecutar `npm run lint`, `npm test` y `npm run build`.
