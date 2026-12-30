import axios from "axios";
import BaseService from "./BaseService";
import Auth from "../modules/Auth";

export const FEATURES_CACHE_TTL_MS = 5 * 60 * 1000;

export const DEFAULT_FEATURE_FLAGS = Object.freeze({
  stripeEnabled: false,
  specialistsEnabled: false,
  couponsEnabled: false,
});

export const normalizeFeatureFlags = (data) => ({
  stripeEnabled: data?.stripeEnabled === true,
  specialistsEnabled: data?.specialistsEnabled === true,
  couponsEnabled: data?.couponsEnabled === true,
});

let cachedFeatures = null;
let cachedFeaturesExpiresAt = 0;
let cachedFeaturesSessionKey = null;
let inFlightFeaturesPromise = null;
let inFlightFeaturesSessionKey = null;
let featuresCacheVersion = 0;

const getCurrentSessionKey = () => {
  const token = Auth.getToken?.();
  return typeof token === "string" && token.length > 0 ? token : null;
};

const clearStoredCache = () => {
  cachedFeatures = null;
  cachedFeaturesExpiresAt = 0;
  cachedFeaturesSessionKey = null;
};

export function getCachedFeatures() {
  if (cachedFeatures !== null) {
    if (
      cachedFeaturesSessionKey === getCurrentSessionKey() &&
      Date.now() < cachedFeaturesExpiresAt
    ) {
      return { ...cachedFeatures };
    }
    clearStoredCache();
  }
  return null;
}

export function getCachedFeaturesExpiresAt() {
  if (
    cachedFeatures !== null &&
    cachedFeaturesSessionKey === getCurrentSessionKey() &&
    Date.now() < cachedFeaturesExpiresAt
  ) {
    return cachedFeaturesExpiresAt;
  }
  return 0;
}

export function getFeaturesCacheVersion() {
  return featuresCacheVersion;
}

export function clearFeaturesCache() {
  featuresCacheVersion += 1;
  clearStoredCache();
  inFlightFeaturesPromise = null;
  inFlightFeaturesSessionKey = null;
}

Auth.onSessionChange?.(() => {
  clearFeaturesCache();
});

export default class FeatureService extends BaseService {
  static getCachedFeatures() {
    return getCachedFeatures();
  }

  static getCachedFeaturesExpiresAt() {
    return getCachedFeaturesExpiresAt();
  }

  static getFeaturesCacheVersion() {
    return getFeaturesCacheVersion();
  }

  static clearFeaturesCache() {
    clearFeaturesCache();
  }

  static getFeatures({ ttlMs = FEATURES_CACHE_TTL_MS, forceRefresh = false } = {}) {
    const requestSessionKey = getCurrentSessionKey();

    if (!forceRefresh) {
      const cached = getCachedFeatures();
      if (cached !== null) {
        return Promise.resolve({ data: cached });
      }
      if (inFlightFeaturesPromise && inFlightFeaturesSessionKey === requestSessionKey) {
        return inFlightFeaturesPromise;
      }
    }

    if (
      forceRefresh ||
      (inFlightFeaturesPromise && inFlightFeaturesSessionKey !== requestSessionKey)
    ) {
      featuresCacheVersion += 1;
    }

    const requestVersion = featuresCacheVersion;
    const headers = this.getHeaders();
    const promise = axios
      .get(BaseService.getURL("v2/features"), headers)
      .then((response) => {
        const normalized = normalizeFeatureFlags(response?.data);
        const isCurrent =
          featuresCacheVersion === requestVersion &&
          getCurrentSessionKey() === requestSessionKey;
        if (isCurrent) {
          cachedFeatures = normalized;
          cachedFeaturesExpiresAt = Date.now() + ttlMs;
          cachedFeaturesSessionKey = requestSessionKey;
          return { data: { ...normalized } };
        }
        return { data: { ...normalized }, stale: true };
      })
      .finally(() => {
        if (inFlightFeaturesPromise === promise) {
          inFlightFeaturesPromise = null;
          inFlightFeaturesSessionKey = null;
        }
      });

    inFlightFeaturesPromise = promise;
    inFlightFeaturesSessionKey = requestSessionKey;
    return promise;
  }
}
