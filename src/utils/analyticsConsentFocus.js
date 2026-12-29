const ANALYTICS_CONSENT_OPEN_EVENT = 'enarm:analytics-consent-open';

export function requestAnalyticsConsentFocus(trigger = null) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  const resolvedTrigger =
    trigger ||
    (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null);
  window.dispatchEvent(
    new CustomEvent(ANALYTICS_CONSENT_OPEN_EVENT, {
      detail: { trigger: resolvedTrigger },
    })
  );
}

export function subscribeAnalyticsConsentFocus(listener) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handleEvent = (event) => {
    listener(event?.detail?.trigger ?? null);
  };
  window.addEventListener(ANALYTICS_CONSENT_OPEN_EVENT, handleEvent);
  return () => {
    window.removeEventListener(ANALYTICS_CONSENT_OPEN_EVENT, handleEvent);
  };
}
