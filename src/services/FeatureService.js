import axios from "axios";
import BaseService from "./BaseService";

export const FEATURES_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedFeaturesResponse = null;
let cachedFeaturesExpiresAt = 0;
let inFlightFeaturesPromise = null;
let featuresCacheVersion = 0;

export function getCachedFeatures() {
  if (cachedFeaturesResponse !== null && Date.now() < cachedFeaturesExpiresAt) {
    return cachedFeaturesResponse;
  }
  if (cachedFeaturesResponse !== null) {
    cachedFeaturesResponse = null;
    cachedFeaturesExpiresAt = 0;
  }
  return null;
}

export function clearFeaturesCache() {
  featuresCacheVersion += 1;
  cachedFeaturesResponse = null;
  cachedFeaturesExpiresAt = 0;
  inFlightFeaturesPromise = null;
}

export default class FeatureService extends BaseService {
  static getCachedFeatures() {
    return getCachedFeatures();
  }

  static clearFeaturesCache() {
    clearFeaturesCache();
  }

  static getFeatures({ ttlMs = FEATURES_CACHE_TTL_MS, forceRefresh = false } = {}) {
    if (!forceRefresh) {
      const cached = getCachedFeatures();
      if (cached !== null) {
        return Promise.resolve(cached);
      }
      if (inFlightFeaturesPromise) {
        return inFlightFeaturesPromise;
      }
    } else {
      featuresCacheVersion += 1;
    }

    const requestVersion = featuresCacheVersion;
    const headers = this.getHeaders();
    const promise = axios
      .get(BaseService.getURL("v2/features"), headers)
      .then((response) => {
        if (featuresCacheVersion === requestVersion) {
          cachedFeaturesResponse = response;
          cachedFeaturesExpiresAt = Date.now() + ttlMs;
        }
        return response;
      })
      .finally(() => {
        if (inFlightFeaturesPromise === promise) {
          inFlightFeaturesPromise = null;
        }
      });

    inFlightFeaturesPromise = promise;
    return promise;
  }
}
