import axios from "axios";
import Auth from "../modules/Auth";

if (axios.defaults) {
  axios.defaults.timeout = 10000;
}

class BaseService {

  static getURL(url) {
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 
      (window.location.hostname === 'localhost' 
        ? 'http://localhost:3000' 
        : 'https://enarmapi.godieboy.com');
    return `${apiBaseUrl}/${url}`;
  }

  static getHeaders() {
    let token = `bearer ${Auth.getToken()}`;
    return { headers: { Authorization: token }, params: {} };
  }

  static buildRequestConfig({ auth = true, headers, params, data, signal } = {}) {
    const baseConfig = auth ? this.getHeaders() : {};
    const config = { ...baseConfig };

    if (headers) {
      config.headers = { ...config.headers, ...headers };
    }
    if (params !== undefined) {
      config.params = params;
    }
    if (data !== undefined) {
      config.data = data;
    }
    if (signal !== undefined) {
      config.signal = signal;
    }

    if (!auth && Object.keys(config).length === 0) {
      return undefined;
    }
    return config;
  }

  static get(path, options) {
    const url = this.getURL(path);
    const config = this.buildRequestConfig(options);
    return config ? axios.get(url, config) : axios.get(url);
  }

  static post(path, data, options) {
    const url = this.getURL(path);
    const config = this.buildRequestConfig(options);
    return config ? axios.post(url, data, config) : axios.post(url, data);
  }

  static put(path, data, options) {
    const url = this.getURL(path);
    const config = this.buildRequestConfig(options);
    return config ? axios.put(url, data, config) : axios.put(url, data);
  }

  static patch(path, data, options) {
    const url = this.getURL(path);
    const config = this.buildRequestConfig(options);
    return config ? axios.patch(url, data, config) : axios.patch(url, data);
  }

  static delete(path, options) {
    const url = this.getURL(path);
    const config = this.buildRequestConfig(options);
    return config ? axios.delete(url, config) : axios.delete(url);
  }

  static upsert(path, id, data, options) {
    if (id > 0) {
      return this.put(`${path}/${id}`, data, options);
    }
    return this.post(path, data, options);
  }

}

export default BaseService;
