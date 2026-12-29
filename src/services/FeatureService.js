import axios from "axios";
import BaseService from "./BaseService";

export const FEATURES_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedFeaturesResponse = null;
let cachedFeaturesAt = 0;
let inFlightFeaturesPromise = null;

const isFeaturesCacheValid = () => (
  cachedFeaturesResponse !== null && (Date.now() - cachedFeaturesAt) < FEATURES_CACHE_TTL_MS
);

export const getCachedFeaturesResponse = () => (
  isFeaturesCacheValid() ? cachedFeaturesResponse : null
);

export const clearFeaturesCache = () => {
  cachedFeaturesResponse = null;
  cachedFeaturesAt = 0;
  inFlightFeaturesPromise = null;
};

export default class FeatureService extends BaseService {
  static getCachedFeatures() {
    return getCachedFeaturesResponse();
  }

  static clearFeaturesCache() {
    clearFeaturesCache();
  }

  static getFeatures({ forceRefresh = false } = {}) {
    if (!forceRefresh && isFeaturesCacheValid()) {
      return Promise.resolve(cachedFeaturesResponse);
    }

    if (!forceRefresh && inFlightFeaturesPromise) {
      return inFlightFeaturesPromise;
    }

    const headers = this.getHeaders();
    const request = axios.get(BaseService.getURL("v2/features"), headers)
      .then((response) => {
        if (inFlightFeaturesPromise === request) {
          cachedFeaturesResponse = response;
          cachedFeaturesAt = Date.now();
          inFlightFeaturesPromise = null;
        }
        return response;
      })
      .catch((error) => {
        if (inFlightFeaturesPromise === request) {
          inFlightFeaturesPromise = null;
        }
        throw error;
      });

    inFlightFeaturesPromise = request;
    return request;
  }
}
