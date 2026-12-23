import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import AIService from '../../services/AIService';
import { confirmDialog } from '../../services/AlertService';
import { getRateLimitMessage } from '../utils/errorMessages';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const PROVIDERS = [
  {
    value: 'google',
    label: 'Google (Gemini)',
    baseUrlPlaceholder: 'No aplica para Google',
    modelPlaceholder: 'gemini-1.5-flash',
  },
  {
    value: 'openai_compatible',
    label: 'OpenAI compatible (OpenRouter, etc.)',
    baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
    modelPlaceholder: 'openai/gpt-4o-mini',
  },
  {
    value: 'anthropic_compatible',
    label: 'Anthropic compatible (Claude, etc.)',
    baseUrlPlaceholder: 'https://api.anthropic.com',
    modelPlaceholder: 'claude-3-5-haiku-latest',
  },
];

const SOURCE_LABELS = {
  database: 'Base de datos',
  environment: 'Variable de entorno',
  none: 'Sin configurar',
};

const SERVICE_UNAVAILABLE_MESSAGE = 'El servicio de IA no está disponible en este momento. Intenta de nuevo más tarde.';
const SAVE_ERROR_FALLBACK = 'No se pudo guardar la configuración de IA. Revisa los datos e intenta de nuevo.';
const TEST_ERROR_FALLBACK = 'No se pudo probar la conexión con el proveedor de IA.';
const LOAD_ERROR_FALLBACK = 'No se pudo cargar la configuración de IA.';

const normalizeSettings = (data) => {
  const provider = PROVIDERS.some((option) => option.value === data?.provider)
    ? data.provider
    : 'google';
  const source = Object.prototype.hasOwnProperty.call(SOURCE_LABELS, data?.source)
    ? data.source
    : 'none';
  const updatedBy = data?.updated_by && typeof data.updated_by === 'object'
    ? { username: typeof data.updated_by.username === 'string' ? data.updated_by.username.trim() : '' }
    : null;
  return {
    provider,
    base_url: typeof data?.base_url === 'string' ? data.base_url : '',
    model: typeof data?.model === 'string' ? data.model : '',
    api_key_configured: data?.api_key_configured === true,
    source,
    updated_at: typeof data?.updated_at === 'string' && data.updated_at ? data.updated_at : null,
    updated_by: updatedBy?.username ? updatedBy : null,
  };
};

const formatUpdatedAt = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const stringsOf = (value) => (Array.isArray(value) ? value : [value])
  .filter((item) => typeof item === 'string' && item.trim())
  .map((item) => item.trim().slice(0, 300));

const extractApiError = (err, fallback) => {
  const rateLimitMessage = getRateLimitMessage(err);
  if (rateLimitMessage) return rateLimitMessage;
  const status = err?.response?.status;
  if (status === 503) return SERVICE_UNAVAILABLE_MESSAGE;
  if (status === 401) return 'Tu sesión expiró. Inicia sesión de nuevo.';
  if (status === 403) return 'No tienes permisos para administrar la configuración de IA.';
  const data = err?.response?.data;
  if (typeof data?.error === 'string' && data.error.trim()) return data.error.trim().slice(0, 300);
  if (typeof data?.errors === 'string' && data.errors.trim()) return data.errors.trim().slice(0, 300);
  if (Array.isArray(data?.errors)) {
    const messages = stringsOf(data.errors);
    if (messages.length > 0) return messages.join(' ');
  }
  if (data?.errors && typeof data.errors === 'object') {
    const messages = Object.values(data.errors).flatMap(stringsOf);
    if (messages.length > 0) return messages.join(' ');
  }
  return fallback;
};

const V2AdminAISettings = () => {
  const history = useHistory();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({ provider: 'google', base_url: '', model: '' });
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [clearingKey, setClearingKey] = useState(false);
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const isDirtyRef = useRef(false);
  const isMountedRef = useRef(true);
  const loadSeqRef = useRef(0);

  const markDirty = useCallback(() => {
    isDirtyRef.current = true;
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      loadSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!isDirtyRef.current) return undefined;
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (typeof history?.block !== 'function') return undefined;
    const unblock = history.block(() => {
      if (!isDirtyRef.current) return undefined;
      return 'Tienes cambios sin guardar. ¿Deseas salir de esta página?';
    });
    return () => {
      if (typeof unblock === 'function') unblock();
    };
  }, [history]);

  const clearMessages = () => {
    setFormError(null);
    setNotice(null);
    setTestResult(null);
  };

  const loadSettings = useCallback(async () => {
    loadSeqRef.current += 1;
    const requestId = loadSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const response = await AIService.getAdminAISettings();
      if (!isMountedRef.current || loadSeqRef.current !== requestId) return;
      const next = normalizeSettings(response?.data || {});
      setSettings(next);
      setForm({ provider: next.provider, base_url: next.base_url, model: next.model });
      setApiKey('');
      setFormError(null);
      setNotice(null);
      setTestResult(null);
      isDirtyRef.current = false;
    } catch (err) {
      if (!isMountedRef.current || loadSeqRef.current !== requestId) return;
      console.error('Error loading AI settings:', err?.response?.status ?? 'sin estado');
      setLoadError(extractApiError(err, LOAD_ERROR_FALLBACK));
    } finally {
      if (isMountedRef.current && loadSeqRef.current === requestId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const goBack = async () => {
    if (isDirtyRef.current) {
      const confirmed = await confirmDialog(
        'Cambios sin guardar',
        '¿Deseas salir sin guardar los cambios de la configuración de IA?'
      );
      if (!isMountedRef.current || !confirmed) return;
    }
    if (!isMountedRef.current) return;
    isDirtyRef.current = false;
    history.push('/admin');
  };

  const handleFieldChange = (field, value) => {
    markDirty();
    setForm((prev) => ({ ...prev, [field]: value }));
    clearMessages();
  };

  const handleApiKeyChange = (event) => {
    markDirty();
    setApiKey(event.target.value);
    clearMessages();
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving || testing || clearingKey) return;
    const typedKey = apiKey.trim();
    const payload = {
      provider: form.provider,
      model: form.model.trim(),
    };
    if (form.provider !== 'google') payload.base_url = form.base_url.trim();
    if (typedKey) payload.api_key = typedKey;
    setSaving(true);
    clearMessages();
    try {
      const response = await AIService.updateAdminAISettings(payload);
      if (!isMountedRef.current) return;
      const next = normalizeSettings(response?.data || {});
      setSettings(next);
      setForm({ provider: next.provider, base_url: next.base_url, model: next.model });
      isDirtyRef.current = false;
      setNotice('Configuración guardada.');
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error saving AI settings:', err?.response?.status ?? 'sin estado');
      setFormError(extractApiError(err, SAVE_ERROR_FALLBACK));
    } finally {
      if (isMountedRef.current) {
        setApiKey('');
        setSaving(false);
      }
    }
  };

  const handleClearKey = async () => {
    if (!settings?.api_key_configured || saving || testing || clearingKey) return;
    const confirmed = await confirmDialog(
      'Quitar clave de API',
      '¿Deseas quitar la clave de API configurada? La IA dejará de estar disponible hasta que configures otra.'
    );
    if (!isMountedRef.current || !confirmed) return;
    setClearingKey(true);
    clearMessages();
    try {
      const clearPayload = {
        provider: settings.provider,
        model: settings.model,
        clear_api_key: true,
      };
      if (settings.provider !== 'google') clearPayload.base_url = settings.base_url;
      const response = await AIService.updateAdminAISettings(clearPayload);
      if (!isMountedRef.current) return;
      const next = normalizeSettings(response?.data || {});
      const hadUnsavedChanges = isDirtyRef.current;
      setSettings(next);
      if (!hadUnsavedChanges) {
        setForm({ provider: next.provider, base_url: next.base_url, model: next.model });
        isDirtyRef.current = false;
      }
      setNotice(next.api_key_configured
        ? 'Clave de base de datos eliminada; sigue activa la configuración de entorno.'
        : 'Clave de API eliminada.');
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error clearing AI API key:', err?.response?.status ?? 'sin estado');
      setFormError(extractApiError(err, 'No se pudo quitar la clave de API. Intenta de nuevo.'));
    } finally {
      if (isMountedRef.current) {
        setApiKey('');
        setClearingKey(false);
      }
    }
  };

  const handleTestConnection = async () => {
    if (saving || testing || clearingKey) return;
    setTesting(true);
    setFormError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const response = await AIService.testAdminAIConnection();
      if (!isMountedRef.current) return;
      const data = response?.data || {};
      const ok = data.ok === true;
      const message = typeof data.message === 'string' && data.message.trim()
        ? data.message.trim().slice(0, 300)
        : (ok ? 'Conexión con el proveedor de IA verificada.' : TEST_ERROR_FALLBACK);
      setTestResult({ ok, message });
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error testing AI connection:', err?.response?.status ?? 'sin estado');
      setTestResult({ ok: false, message: extractApiError(err, TEST_ERROR_FALLBACK) });
    } finally {
      if (isMountedRef.current) setTesting(false);
    }
  };

  const preset = PROVIDERS.find((option) => option.value === form.provider) || PROVIDERS[0];
  const source = settings?.source && SOURCE_LABELS[settings.source] ? settings.source : 'none';
  const sourceLabel = SOURCE_LABELS[source];
  const updatedAt = formatUpdatedAt(settings?.updated_at);
  const updatedByUsername = settings?.updated_by?.username || '';
  const updatedText = [updatedAt, updatedByUsername ? `por ${updatedByUsername}` : ''].filter(Boolean).join(' · ');
  const busy = saving || testing || clearingKey;

  const header = (
    <header className='v2-case-editor-header'>
      <button
        type='button'
        className='v2-btn-tonal v2-case-editor-back'
        onClick={goBack}
        disabled={busy}
      >
        <i className='material-icons' aria-hidden='true'>arrow_back</i>
        Volver
      </button>
      <div>
        <h1 className='v2-headline-large v2-m-0'>Inteligencia artificial</h1>
        <p className='v2-body-medium v2-opacity-70 v2-m-0'>
          Configura el proveedor y modelo de IA que usa la plataforma.
        </p>
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className='v2-page-container v2-page-wide v2-case-editor' aria-busy='true'>
        {header}
        <div className='v2-center-state v2-p-40' role='status' aria-label='Cargando configuración de IA'>
          <V2Spinner label='Cargando configuración de IA' />
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando configuración…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className='v2-page-container v2-page-wide v2-case-editor'>
        {header}
        <section className='v2-card v2-text-center' role='alert'>
          <div className='v2-icon-box-xl v2-icon-box-error v2-mx-auto v2-mb-16'>
            <i className='material-icons' style={{ fontSize: '32px' }} aria-hidden='true'>error_outline</i>
          </div>
          <p className='v2-title-large v2-mb-8'>{loadError}</p>
          <div className='v2-flex v2-flex-wrap v2-gap-12 v2-flex-justify-center v2-mt-24'>
            <button type='button' className='v2-btn-tonal' onClick={goBack}>Volver al panel</button>
            <button type='button' className='v2-btn-filled' onClick={loadSettings}>Reintentar</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className='v2-page-container v2-page-wide v2-case-editor'>
      {header}

      <form className='v2-case-editor-form' onSubmit={handleSave} noValidate autoComplete='off'>
        <section className='v2-card v2-mb-24' aria-label='Estado actual de la configuración de IA'>
          <h2 className='v2-title-large v2-m-0 v2-mb-16'>Estado actual</h2>
          <div className='v2-case-editor-grid-2'>
            <div>
              <p className='v2-label-medium v2-opacity-70 v2-m-0'>Origen</p>
              <p className='v2-body-medium v2-m-0'>{sourceLabel}</p>
            </div>
            <div>
              <p className='v2-label-medium v2-opacity-70 v2-m-0'>Última actualización</p>
              <p className='v2-body-medium v2-m-0' title={settings?.updated_at || undefined}>
                {updatedText || 'Sin actualizaciones registradas.'}
              </p>
            </div>
          </div>
        </section>

        <section className='v2-card'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>auto_awesome</i>
            </span>
            <div>
              <h2 className='v2-title-large v2-m-0'>Configuración del proveedor</h2>
              <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mt-4'>
                Selecciona el servicio de IA y define sus parámetros de conexión.
              </p>
            </div>
          </div>

          <div className='v2-form-group'>
            <label htmlFor='ai-provider'>Proveedor</label>
            <select
              id='ai-provider'
              className='v2-input v2-select'
              name='provider'
              value={form.provider}
              onChange={(event) => handleFieldChange('provider', event.target.value)}
              aria-required='true'
            >
              {PROVIDERS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div className='v2-case-editor-grid-2'>
            <div className='v2-form-group'>
              <label htmlFor='ai-base-url'>URL base</label>
              <input
                id='ai-base-url'
                className='v2-input'
                name='base_url'
                type='url'
                value={form.base_url}
                onChange={(event) => handleFieldChange('base_url', event.target.value)}
                placeholder={preset.baseUrlPlaceholder}
                autoComplete='off'
                spellCheck={false}
                disabled={form.provider === 'google'}
              />
              <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                {form.provider === 'google'
                  ? 'Google usa el SDK de Gemini; la URL base no aplica.'
                  : form.provider === 'anthropic_compatible'
                    ? 'Para Anthropic usa https://api.anthropic.com.'
                    : 'Para OpenRouter usa https://openrouter.ai/api/v1.'}
              </p>
            </div>
            <div className='v2-form-group'>
              <label htmlFor='ai-model'>Modelo</label>
              <input
                id='ai-model'
                className='v2-input'
                name='model'
                type='text'
                value={form.model}
                onChange={(event) => handleFieldChange('model', event.target.value)}
                placeholder={preset.modelPlaceholder}
                autoComplete='off'
                spellCheck={false}
              />
            </div>
          </div>

          <section className='v2-card-tonal v2-mt-16' style={{ padding: '20px' }} aria-label='Clave de API'>
            <div className='v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-12'>
              <div>
                <h3 className='v2-title-medium v2-m-0'>Clave de API</h3>
                <p className='v2-body-small v2-opacity-70 v2-m-0'>
                  La clave se guarda en el servidor y nunca vuelve a mostrarse.
                </p>
              </div>
              <div className='v2-flex v2-flex-align-center v2-gap-12'>
                <span className={`v2-badge ${settings?.api_key_configured ? 'v2-badge-primary' : 'v2-badge-tertiary'}`}>
                  {settings?.api_key_configured ? 'Clave configurada' : 'Sin clave'}
                </span>
                <button
                  type='button'
                  className='v2-btn-tonal v2-btn-sm'
                  onClick={handleClearKey}
                  disabled={!settings?.api_key_configured || busy}
                >
                  <i className='material-icons' aria-hidden='true'>delete_outline</i>
                  {clearingKey ? 'Quitando…' : 'Quitar clave'}
                </button>
              </div>
            </div>
            <div className='v2-form-group v2-mt-16 v2-mb-0'>
              <label htmlFor='ai-api-key'>Reemplazar clave</label>
              <input
                id='ai-api-key'
                className='v2-input'
                name='api_key'
                type='password'
                value={apiKey}
                onChange={handleApiKeyChange}
                placeholder='Dejar vacío para conservar la clave actual'
                autoComplete='new-password'
                autoCapitalize='none'
                autoCorrect='off'
                spellCheck={false}
                aria-describedby='ai-api-key-help'
              />
              <p id='ai-api-key-help' className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                Escribe una nueva clave solo si deseas reemplazarla; déjalo vacío para conservar la actual.
              </p>
            </div>
          </section>

          <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mt-24'>
            <button
              type='button'
              className='v2-btn-outlined'
              onClick={handleTestConnection}
              disabled={busy}
            >
              <i className='material-icons' aria-hidden='true'>power</i>
              {testing ? 'Probando…' : 'Probar conexión'}
            </button>
            {testResult && (
              <div
                className={testResult.ok
                  ? 'v2-card-tonal v2-flex v2-flex-align-center v2-gap-8'
                  : 'v2-card v2-bg-error-container v2-flex v2-flex-align-center v2-gap-8'}
                role={testResult.ok ? 'status' : 'alert'}
                style={{ padding: '12px 16px', flex: '1 1 260px' }}
              >
                <i className='material-icons' aria-hidden='true'>
                  {testResult.ok ? 'check_circle' : 'error_outline'}
                </i>
                <span className='v2-body-medium v2-m-0'>{testResult.message}</span>
              </div>
            )}
          </div>

          {formError && (
            <div className='v2-card v2-bg-error-container v2-mt-16' role='alert' style={{ padding: '16px' }}>
              <div className='v2-flex v2-flex-align-center v2-gap-8'>
                <i className='material-icons' aria-hidden='true'>error_outline</i>
                <span className='v2-body-medium v2-m-0'>{formError}</span>
              </div>
            </div>
          )}
          {notice && (
            <p className='v2-body-medium v2-text-primary v2-mt-16 v2-mb-0' role='status'>{notice}</p>
          )}
        </section>

        <div className='v2-case-editor-actions' style={{ position: 'static' }}>
          <button type='button' className='v2-btn-tonal' onClick={goBack} disabled={busy}>
            Cancelar
          </button>
          <button type='submit' className='v2-btn-filled' disabled={busy}>
            <i className='material-icons' aria-hidden='true'>save</i>
            {saving ? 'Guardando…' : 'Guardar configuración'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default V2AdminAISettings;
