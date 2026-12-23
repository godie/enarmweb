import axios from "axios";
import BaseService from "./BaseService";

export default class AIService extends BaseService {
  static generateQuestion(prompt) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("ai/generate_question"), { prompt }, headers);
  }

  static generateClinicalCase(prompt) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("ai/generate_clinical_case"), { prompt }, headers);
  }

  static bulkCreateExam(formData) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("ai/bulk_create_exam"), formData, {
      ...headers,
      headers: {
        ...headers.headers,
        "Content-Type": "multipart/form-data",
      },
    });
  }

  static generateFlashcards(payload) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/ai/generate-flashcards"), payload, headers);
  }

  // Configuracion admin de IA. La clave es write-only: nunca se lee de vuelta.
  static getAdminAISettings() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/admin/ai_settings"), headers);
  }

  static updateAdminAISettings(payload) {
    const headers = this.getHeaders();
    return axios.put(BaseService.getURL("v2/admin/ai_settings"), payload, headers);
  }

  static testAdminAIConnection() {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/admin/ai_settings/test"), {}, headers);
  }
}
