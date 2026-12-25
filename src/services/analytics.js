import { useSyncExternalStore } from 'react';

export const ANALYTICS_CONSENT_KEY = 'enarm_analytics_consent';
const OPT_OUT_KEY = 'enarm_analytics_opt_out';
const CONSENT_VALUES = new Set(['accepted', 'rejected']);
const BLOCKED_PROPERTY_PATTERN = /(^|[^a-z])(password|passcode|secret|token|email|correo|username|user_name|first_name|last_name|full_name|name|nombre|apellido|answer|respuesta|question|pregunta|clinical|vignette|message|mensaje|note|nota|rejection|phone|telefono)([^a-z]|$)/i;
const URL_PROPERTY_PATTERN = /(url|referr|path)/i;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const MAX_STRING_LENGTH = 200;

const EMPTY_FLAGS = Object.freeze({});
let flagsSnapshot = EMPTY_FLAGS;
const flagListeners = new Set();

const readStoredConsent = () => {
    try {
        if (typeof window === 'undefined') return 'unset';
        const storage = window.localStorage;
        if (!storage) return 'unset';
        if (storage.getItem(OPT_OUT_KEY) === '1') return 'rejected';
        const stored = storage.getItem(ANALYTICS_CONSENT_KEY);
        return CONSENT_VALUES.has(stored) ? stored : 'unset';
    } catch {
        return 'unset';
    }
};

const AUTH_STORAGE_KEYS = new Set(['token', 'userInfo']);
const STORAGE_HANDLER_KEY = '__ENARM_ANALYTICS_STORAGE_HANDLER__';

let consentSnapshot = readStoredConsent();
const consentListeners = new Set();

const emitConsent = () => {
    consentListeners.forEach((listener) => {
        try {
            listener();
        } catch {
            // Un suscriptor roto no debe afectar a la app ni al SDK.
        }
    });
};

let status = 'idle';
let initPromise = null;
let client = null;
let pendingUserId = null;
let currentUserId = null;

const readConfig = () => {
    const env = import.meta.env || {};
    const key = typeof env.VITE_POSTHOG_KEY === 'string' ? env.VITE_POSTHOG_KEY.trim() : '';
    const host = typeof env.VITE_POSTHOG_HOST === 'string' ? env.VITE_POSTHOG_HOST.trim() : '';
    if (!key || !host) return null;
    return { key, host };
};

const isEnvironmentBlocked = () => {
    const env = import.meta.env || {};
    if (env.MODE === 'test') return true;
    if (typeof navigator !== 'undefined' && navigator.webdriver === true) return true;
    if (typeof window !== 'undefined' && window.__ENARM_DISABLE_ANALYTICS__ === true) return true;
    return false;
};

const isRuntimeDisabled = () => {
    if (consentSnapshot !== 'accepted') return true;
    if (isEnvironmentBlocked()) return true;
    try {
        if (typeof window !== 'undefined' && window.localStorage.getItem(OPT_OUT_KEY) === '1') return true;
    } catch {
        // Si localStorage está bloqueado no se puede leer el opt-out; se mantiene el resto de guardas.
    }
    return false;
};

export function isAnalyticsConfigured() {
    return Boolean(readConfig()) && !isEnvironmentBlocked();
}

const getAppOrigin = () => {
    try {
        return typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    } catch {
        return '';
    }
};

const getAppHost = () => {
    try {
        return typeof window !== 'undefined' && window.location?.host ? window.location.host : '';
    } catch {
        return '';
    }
};

const RECOVERY_ROUTE_PATTERN = /^\/(?:forgot-password|reset-password)(?:\/|$)/i;
const ROUTE_TEMPLATES = [
    [/^\/$/, '/'],
    [/^\/login$/, '/login'],
    [/^\/signup$/, '/signup'],
    [/^\/dashboard$/, '/dashboard'],
    [/^\/leaderboard$/, '/leaderboard'],
    [/^\/imagenes$/, '/imagenes'],
    [/^\/flashcards$/, '/flashcards'],
    [/^\/flashcards\/repaso$/, '/flashcards/repaso'],
    [/^\/flashcards\/crear$/, '/flashcards/crear'],
    [/^\/biblioteca$/, '/biblioteca'],
    [/^\/errores$/, '/errores'],
    [/^\/caso\/[^/]+$/, '/caso/:identificador'],
    [/^\/perfil$/, '/perfil'],
    [/^\/practica$/, '/practica'],
    [/^\/contribuir$/, '/contribuir'],
    [/^\/mis-contribuciones$/, '/mis-contribuciones'],
    [/^\/onboarding$/, '/onboarding'],
    [/^\/simulacro\/setup$/, '/simulacro/setup'],
    [/^\/simulacro\/sesion\/[^/]+$/, '/simulacro/sesion/:id'],
    [/^\/simulacro\/resumen$/, '/simulacro/resumen'],
    [/^\/perfil\/publico\/[^/]+$/, '/perfil/publico/:userId'],
    [/^\/checkout$/, '/checkout'],
    [/^\/caso-estudio\/[^/]+$/, '/caso-estudio/:id'],
    [/^\/mensajes$/, '/mensajes'],
    [/^\/suscripcion$/, '/suscripcion'],
    [/^\/cupones$/, '/cupones'],
    [/^\/admin$/, '/admin'],
    [/^\/admin\/usuarios$/, '/admin/usuarios'],
    [/^\/admin\/flashcards\/moderacion$/, '/admin/flashcards/moderacion'],
    [/^\/admin\/flashcards$/, '/admin/flashcards'],
    [/^\/admin\/flashcards\/new$/, '/admin/flashcards/new'],
    [/^\/admin\/flashcards\/[^/]+\/edit$/, '/admin/flashcards/:id/edit'],
    [/^\/admin\/especialidades$/, '/admin/especialidades'],
    [/^\/admin\/new\/especialidad$/, '/admin/new/especialidad'],
    [/^\/admin\/edit\/especialidad\/[^/]+$/, '/admin/edit/especialidad/:identificador'],
    [/^\/admin\/logros$/, '/admin/logros'],
    [/^\/admin\/logros\/new$/, '/admin/logros/new'],
    [/^\/admin\/logros\/edit\/[^/]+$/, '/admin/logros/edit/:id'],
    [/^\/admin\/contribuciones$/, '/admin/contribuciones'],
    [/^\/admin\/revision-clinica$/, '/admin/revision-clinica'],
    [/^\/admin\/ia$/, '/admin/ia'],
    [/^\/admin\/questions$/, '/admin/questions'],
    [/^\/admin\/questions\/new$/, '/admin/questions/new'],
    [/^\/admin\/questions\/[^/]+\/edit$/, '/admin/questions/:id/edit'],
    [/^\/admin\/questions\/[^/]+$/, '/admin/questions/:id'],
    [/^\/admin\/casos\/[^/]+$/, '/admin/casos/:page'],
    [/^\/admin\/edit\/caso\/[^/]+$/, '/admin/edit/caso/:identificador'],
    [/^\/admin\/new\/caso$/, '/admin/new/caso'],
    [/^\/admin\/add\/caso$/, '/admin/add/caso'],
    [/^\/admin\/examenes$/, '/admin/examenes'],
    [/^\/admin\/new\/exam$/, '/admin/new/exam'],
    [/^\/admin\/edit\/exam\/[^/]+$/, '/admin/edit/exam/:identificador'],
];

const extractPathname = (value) => {
    if (typeof value !== 'string') return null;
    const raw = value.trim();
    if (!raw) return null;
    let path = raw;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith('//')) {
        try {
            const base = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : undefined;
            path = new URL(raw, base).pathname || '/';
        } catch {
            return null;
        }
    } else {
        path = raw.split(/[?#]/)[0] || '/';
    }
    if (!path.startsWith('/')) return null;
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    return path;
};

const getRouteTemplate = (value) => {
    const path = extractPathname(value);
    if (!path || RECOVERY_ROUTE_PATTERN.test(path)) return null;
    const match = ROUTE_TEMPLATES.find(([pattern]) => pattern.test(path));
    return match ? match[1] : null;
};

export function sanitizeAnalyticsPath(pathname) {
    return getRouteTemplate(pathname);
}

const URL_LIKE_VALUE_PATTERN = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;
const sanitizeUrlLike = (value) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (!trimmed) return value;
    const protocolRelative = trimmed.match(/^\/\/([^/?#]*)([^?#]*)/);
    if (protocolRelative) {
        let authority = protocolRelative[1];
        const at = authority.lastIndexOf('@');
        if (at >= 0) authority = authority.slice(at + 1);
        const appHost = getAppHost();
        if (!authority || !appHost || authority.toLowerCase() !== appHost.toLowerCase()) return null;
        const path = extractPathname(protocolRelative[2] || '/');
        if (path && RECOVERY_ROUTE_PATTERN.test(path)) return null;
        const route = getRouteTemplate(path || '/');
        return route ? `//${authority}${route}` : null;
    }
    const absolute = trimmed.match(/^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i);
    if (absolute) {
        let authority = absolute[2];
        const at = authority.lastIndexOf('@');
        if (at >= 0) authority = authority.slice(at + 1);
        if (!authority) return null;
        const scheme = absolute[1];
        const origin = `${scheme}://${authority}`;
        const appOrigin = getAppOrigin();
        if (!appOrigin || origin.toLowerCase() !== appOrigin.toLowerCase()) return null;
        const path = extractPathname(absolute[3] || '/');
        if (path && RECOVERY_ROUTE_PATTERN.test(path)) return null;
        const route = getRouteTemplate(path || '/');
        return route ? `${origin}${route}` : null;
    }
    if (trimmed.startsWith('/')) return getRouteTemplate(trimmed);
    return null;
};

const sanitizeCurrentUrl = (value) => {
    const clean = sanitizeUrlLike(value);
    if (typeof clean === 'string' && clean) return clean;
    const origin = getAppOrigin();
    return origin ? `${origin}/` : '/';
};

const DROPPED_PROPERTY_KEYS = new Set([
    'set',
    'set_once',
    'campaign_params',
    'initial_campaign_params',
    'initial_referrer_info',
    'initial_person_info',
    'person_info',
    'referrer_info',
    'search_engine',
    'ph_keyword',
]);
const CAMPAIGN_KEYS = new Set([
    'gad_source',
    'mc_cid',
    'gclid',
    'gclsrc',
    'dclid',
    'gbraid',
    'wbraid',
    'fbclid',
    'msclkid',
    'twclid',
    'li_fat_id',
    'igshid',
    'ttclid',
    'rdt_cid',
    'epik',
    'qclid',
    'sccid',
    'oppref',
    'bfcid',
    'irclid',
    '_kx',
    'sscid',
    'scid',
    'campaign_params',
]);
const isCampaignProperty = (key) => {
    const normalized = key.replace(/^\$/, '').toLowerCase();
    const base = normalized.replace(/^(?:initial_|session_entry_)/, '');
    return base.startsWith('utm_') || CAMPAIGN_KEYS.has(base);
};

const sanitizeProperties = (properties = {}) => {
    if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {};
    const sanitized = {};
    Object.entries(properties).forEach(([key, value]) => {
        if (typeof key !== 'string' || !key) return;
        const normalizedKey = key.replace(/^\$/, '').toLowerCase();
        const droppedKey = normalizedKey.replace(/^(?:initial_|session_entry_)/, '');
        if (DROPPED_PROPERTY_KEYS.has(droppedKey) || isCampaignProperty(key)) return;
        if (BLOCKED_PROPERTY_PATTERN.test(key)) return;
        if (URL_PROPERTY_PATTERN.test(key)) {
            if (typeof value === 'string') {
                const clean = sanitizeUrlLike(value);
                if (clean != null) sanitized[key] = clean;
            }
            return;
        }
        if (typeof value === 'string') {
            if (URL_LIKE_VALUE_PATTERN.test(value)) {
                const clean = sanitizeUrlLike(value);
                if (clean != null) sanitized[key] = clean;
                return;
            }
            if (EMAIL_PATTERN.test(value)) return;
            if (value.length > MAX_STRING_LENGTH) return;
            sanitized[key] = value;
            return;
        }
        if (typeof value === 'number') {
            if (Number.isFinite(value)) sanitized[key] = value;
            return;
        }
        if (typeof value === 'boolean' || value === null) {
            sanitized[key] = value;
        }
    });
    return sanitized;
};

const emitFlags = () => {
    flagListeners.forEach((listener) => {
        try {
            listener();
        } catch {
            // Un suscriptor roto no debe afectar a la app ni al SDK.
        }
    });
};

const setFlags = (nextFlags) => {
    const next = Object.freeze(nextFlags);
    const currentKeys = Object.keys(flagsSnapshot);
    const nextKeys = Object.keys(next);
    if (currentKeys.length === nextKeys.length && nextKeys.every((key) => flagsSnapshot[key] === next[key])) return;
    flagsSnapshot = next;
    emitFlags();
};

const subscribeFlags = (listener) => {
    flagListeners.add(listener);
    return () => flagListeners.delete(listener);
};

const getFlagSnapshot = () => flagsSnapshot;
const getServerFlagSnapshot = () => EMPTY_FLAGS;

const normalizeUserId = (id) => {
    if (typeof id === 'number') {
        return Number.isSafeInteger(id) && id > 0 ? id : null;
    }
    if (typeof id === 'string') {
        const trimmed = id.trim();
        if (!/^\d+$/.test(trimmed)) return null;
        const parsed = Number(trimmed);
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
};

const handleFeatureFlags = (enabledFlags, variants, context) => {
    if (context?.errorsLoading) {
        setFlags(EMPTY_FLAGS);
        return;
    }
    const next = {};
    if (variants && typeof variants === 'object') {
        Object.entries(variants).forEach(([key, value]) => {
            if (typeof key === 'string' && key) next[key] = Boolean(value);
        });
    }
    if (Array.isArray(enabledFlags)) {
        enabledFlags.forEach((key) => {
            if (typeof key === 'string' && key) next[key] = true;
        });
    }
    setFlags(next);
};

export function getAnalyticsConsent() {
    return consentSnapshot;
}

const subscribeConsent = (listener) => {
    consentListeners.add(listener);
    return () => consentListeners.delete(listener);
};

const getServerConsentSnapshot = () => 'unset';

export function useAnalyticsConsent() {
    return useSyncExternalStore(subscribeConsent, getAnalyticsConsent, getServerConsentSnapshot);
}

const optOutSdk = () => {
    if (!client || typeof client.opt_out_capturing !== 'function') return;
    try {
        client.opt_out_capturing();
    } catch {
        // El opt-out del SDK no debe romper la revocación de consentimiento.
    }
};

const optInSdk = () => {
    if (!client || typeof client.opt_in_capturing !== 'function') return;
    try {
        client.opt_in_capturing();
    } catch {
        // Si el SDK no puede reanudar, captureEvent/capturePageview seguirán protegidos por consentimiento.
    }
};

const applyConsentSnapshot = (nextConsent) => {
    if (nextConsent !== 'unset' && !CONSENT_VALUES.has(nextConsent)) return;
    if (nextConsent === consentSnapshot) return;
    consentSnapshot = nextConsent;
    if (nextConsent === 'accepted') {
        optInSdk();
        emitConsent();
        initAnalytics();
    } else {
        resetAnalytics();
        optOutSdk();
        emitConsent();
    }
};

const ensureConsentSynced = () => {
    const stored = readStoredConsent();
    if (stored !== consentSnapshot) applyConsentSnapshot(stored);
    return consentSnapshot;
};

const readStoredUserId = () => {
    try {
        if (typeof window === 'undefined') return null;
        const raw = window.localStorage?.getItem('userInfo');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed.id ?? null : null;
    } catch {
        return null;
    }
};

const handleStorage = (event) => {
    try {
        if (event.storageArea && typeof window !== 'undefined' && event.storageArea !== window.localStorage) return;
    } catch {
        return;
    }
    if (event.key === null) {
        const previousConsent = consentSnapshot;
        ensureConsentSynced();
        if (previousConsent === consentSnapshot) resetAnalytics();
        return;
    }
    if (event.key === ANALYTICS_CONSENT_KEY || event.key === OPT_OUT_KEY) {
        ensureConsentSynced();
        return;
    }
    if (AUTH_STORAGE_KEYS.has(event.key)) {
        const previousUserId = currentUserId;
        resetAnalytics();
        if (event.key === 'userInfo') {
            try {
                const hasToken = Boolean(window.localStorage.getItem('token'));
                const nextUserId = normalizeUserId(readStoredUserId());
                if (hasToken && nextUserId != null && nextUserId !== previousUserId) {
                    identifyUser(nextUserId);
                }
            } catch {
                // Si localStorage está bloqueado, el reset previo es suficiente.
            }
        }
    }
};

const installStorageSync = () => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    if (window[STORAGE_HANDLER_KEY] === handleStorage) return;
    if (window[STORAGE_HANDLER_KEY]) {
        window.removeEventListener('storage', window[STORAGE_HANDLER_KEY]);
    }
    window[STORAGE_HANDLER_KEY] = handleStorage;
    window.addEventListener('storage', handleStorage);
};

export function setAnalyticsConsent(nextConsent) {
    if (!CONSENT_VALUES.has(nextConsent)) return false;
    try {
        if (typeof window === 'undefined' || !window.localStorage) return false;
        window.localStorage.setItem(ANALYTICS_CONSENT_KEY, nextConsent);
        window.localStorage.removeItem(OPT_OUT_KEY);
    } catch {
        return false;
    }
    consentSnapshot = nextConsent;
    if (nextConsent === 'accepted') {
        optInSdk();
        emitConsent();
        initAnalytics();
    } else {
        resetAnalytics();
        optOutSdk();
        emitConsent();
    }
    return true;
}

export function clearAnalyticsConsent() {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return false;
        window.localStorage.removeItem(ANALYTICS_CONSENT_KEY);
        window.localStorage.removeItem(OPT_OUT_KEY);
    } catch {
        return false;
    }
    consentSnapshot = 'unset';
    resetAnalytics();
    optOutSdk();
    emitConsent();
    return true;
}

export function initAnalytics() {
    ensureConsentSynced();
    if (consentSnapshot !== 'accepted') return Promise.resolve(false);
    if (initPromise) return initPromise;

    const config = readConfig();
    if (!config || isRuntimeDisabled()) {
        status = 'disabled';
        return Promise.resolve(false);
    }

    status = 'loading';
    initPromise = import('posthog-js')
        .then((module) => {
            ensureConsentSynced();
            if (isRuntimeDisabled()) {
                status = 'disabled';
                initPromise = null;
                return false;
            }
            const posthog = module.default || module.posthog;
            if (!posthog || typeof posthog.init !== 'function') {
                throw new Error('PostHog SDK unavailable');
            }
            posthog.init(config.key, {
                api_host: config.host,
                autocapture: false,
                capture_pageview: false,
                capture_pageleave: false,
                save_campaign_params: false,
                save_referrer: false,
                disable_session_recording: true,
                // Los flags de dominio vienen de la API; evita el request inicial de flags con URL cruda.
                advanced_disable_flags: true,
                advanced_disable_decide: true,
                person_profiles: 'identified_only',
                mask_all_text: true,
                mask_all_element_attributes: true,
                session_recording: { maskAllInputs: true },
                get_current_url: sanitizeCurrentUrl,
                sanitize_properties: sanitizeProperties,
            });
            client = posthog;
            status = 'ready';
            if (typeof posthog.onFeatureFlags === 'function') {
                posthog.onFeatureFlags(handleFeatureFlags);
            }
            if (pendingUserId != null) {
                const userId = pendingUserId;
                pendingUserId = null;
                posthog.identify(String(userId));
                currentUserId = userId;
            }
            return true;
        })
        .catch(() => {
            status = 'failed';
            client = null;
            initPromise = null;
            setFlags(EMPTY_FLAGS);
            return false;
        });

    return initPromise;
}

export function identifyUser(id) {
    const normalized = normalizeUserId(id);
    if (normalized == null) return false;
    ensureConsentSynced();
    if (status === 'failed' || status === 'disabled') return false;
    if (!readConfig() || isRuntimeDisabled()) return false;
    if (currentUserId === normalized) return true;

    if (client && status === 'ready') {
        try {
            client.identify(String(normalized));
            currentUserId = normalized;
            return true;
        } catch {
            return false;
        }
    }

    pendingUserId = normalized;
    return true;
}

export function resetAnalytics() {
    pendingUserId = null;
    currentUserId = null;
    setFlags(EMPTY_FLAGS);
    if (client) {
        try {
            client.reset();
        } catch {
            // reset no debe romper el logout de la app.
        }
    }
}

export function captureEvent(name, properties = {}) {
    if (typeof name !== 'string' || !name.trim()) return false;
    ensureConsentSynced();
    if (!client || status !== 'ready' || isRuntimeDisabled()) return false;
    try {
        client.capture(name.trim(), sanitizeProperties(properties));
        return true;
    } catch {
        return false;
    }
}

export function capturePageview(pathname) {
    ensureConsentSynced();
    if (!client || status !== 'ready' || isRuntimeDisabled()) return false;
    const route = sanitizeAnalyticsPath(typeof pathname === 'string' ? pathname : '/');
    if (!route) return false;
    try {
        client.capture('$pageview', { $pathname: route });
        return true;
    } catch {
        return false;
    }
}

export function useFeatureFlag(key) {
    const flags = useSyncExternalStore(subscribeFlags, getFlagSnapshot, getServerFlagSnapshot);
    return typeof key === 'string' && key.length > 0 && flags[key] === true;
}

installStorageSync();
