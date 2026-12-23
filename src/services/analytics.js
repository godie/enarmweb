import { useSyncExternalStore } from 'react';

const OPT_OUT_KEY = 'enarm_analytics_opt_out';
const BLOCKED_PROPERTY_PATTERN = /(^|[^a-z])(password|passcode|secret|token|email|correo|username|user_name|first_name|last_name|full_name|name|nombre|apellido|answer|respuesta|question|pregunta|clinical|vignette|message|mensaje|note|nota|rejection|phone|telefono)([^a-z]|$)/i;
const URL_PROPERTY_PATTERN = /(url|referrer|path)/i;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const MAX_STRING_LENGTH = 200;

const EMPTY_FLAGS = Object.freeze({});
let flagsSnapshot = EMPTY_FLAGS;
const flagListeners = new Set();

let status = 'idle';
let initPromise = null;
let client = null;
let pendingUserId = null;

const readConfig = () => {
    const env = import.meta.env || {};
    const key = typeof env.VITE_POSTHOG_KEY === 'string' ? env.VITE_POSTHOG_KEY.trim() : '';
    const host = typeof env.VITE_POSTHOG_HOST === 'string' ? env.VITE_POSTHOG_HOST.trim() : '';
    if (!key || !host) return null;
    return { key, host };
};

const isRuntimeDisabled = () => {
    const env = import.meta.env || {};
    if (env.MODE === 'test') return true;
    if (typeof navigator !== 'undefined' && navigator.webdriver === true) return true;
    if (typeof window !== 'undefined' && window.__ENARM_DISABLE_ANALYTICS__ === true) return true;
    try {
        if (typeof window !== 'undefined' && window.localStorage.getItem(OPT_OUT_KEY) === '1') return true;
    } catch {
        // Si localStorage está bloqueado no se puede leer el opt-out; se mantiene el resto de guardas.
    }
    return false;
};

const URL_LIKE_VALUE_PATTERN = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;
const sanitizeUrlLike = (value) => {
    if (typeof value !== 'string') return value;
    const protocolRelative = value.match(/^\/\/([^/?#]*)([^?#]*)/);
    if (protocolRelative) {
        let authority = protocolRelative[1];
        const at = authority.lastIndexOf('@');
        if (at >= 0) authority = authority.slice(at + 1);
        return authority ? `//${authority}${protocolRelative[2] || '/'}` : '/';
    }
    const absolute = value.match(/^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i);
    if (absolute) {
        let authority = absolute[2];
        const at = authority.lastIndexOf('@');
        if (at >= 0) authority = authority.slice(at + 1);
        return `${absolute[1]}://${authority}${absolute[3] || '/'}`;
    }
    return value.split(/[?#]/)[0] || '/';
};

const sanitizeProperties = (properties = {}) => {
    if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {};
    const sanitized = {};
    Object.entries(properties).forEach(([key, value]) => {
        if (typeof key !== 'string' || !key) return;
        if (key === '$set' || key === '$set_once') return;
        if (BLOCKED_PROPERTY_PATTERN.test(key)) return;
        if (URL_PROPERTY_PATTERN.test(key)) {
            if (typeof value === 'string') sanitized[key] = sanitizeUrlLike(value);
            return;
        }
        if (typeof value === 'string') {
            if (URL_LIKE_VALUE_PATTERN.test(value)) {
                sanitized[key] = sanitizeUrlLike(value);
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

export function initAnalytics() {
    if (initPromise) return initPromise;

    const config = readConfig();
    if (!config || isRuntimeDisabled()) {
        status = 'disabled';
        return Promise.resolve(false);
    }

    status = 'loading';
    initPromise = import('posthog-js')
        .then((module) => {
            if (isRuntimeDisabled()) {
                status = 'disabled';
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
                disable_session_recording: true,
                person_profiles: 'identified_only',
                mask_all_text: true,
                mask_all_element_attributes: true,
                session_recording: { maskAllInputs: true },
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
            }
            return true;
        })
        .catch(() => {
            status = 'failed';
            client = null;
            setFlags(EMPTY_FLAGS);
            return false;
        });

    return initPromise;
}

export function identifyUser(id) {
    const normalized = normalizeUserId(id);
    if (normalized == null || status === 'failed' || status === 'disabled') return false;
    if (!readConfig() || isRuntimeDisabled()) return false;

    if (client && status === 'ready') {
        try {
            client.identify(String(normalized));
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
    if (!client || status !== 'ready' || isRuntimeDisabled()) return false;
    try {
        client.capture(name.trim(), sanitizeProperties(properties));
        return true;
    } catch {
        return false;
    }
}

export function capturePageview(pathname) {
    if (!client || status !== 'ready' || isRuntimeDisabled()) return false;
    const cleanPath = sanitizeUrlLike(typeof pathname === 'string' ? pathname : '/');
    if (!cleanPath.startsWith('/')) return false;
    try {
        client.capture('$pageview', { $pathname: cleanPath });
        return true;
    } catch {
        return false;
    }
}

export function useFeatureFlag(key) {
    const flags = useSyncExternalStore(subscribeFlags, getFlagSnapshot, getServerFlagSnapshot);
    return typeof key === 'string' && key.length > 0 && flags[key] === true;
}
