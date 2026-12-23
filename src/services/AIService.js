import BaseService from "./BaseService";

export default class AIService extends BaseService {
  static generateQuestion(prompt) {
    return this.post("ai/generate_question", { prompt });
  }

  static generateClinicalCase(prompt) {
    return this.post("ai/generate_clinical_case", { prompt });
  }

  static bulkCreateExam(formData) {
    return this.post("ai/bulk_create_exam", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  }

  static generateFlashcards(payload) {
    return this.post("v2/ai/generate-flashcards", payload);
  }

  // Configuracion admin de IA. La clave es write-only: nunca se lee de vuelta.
  static getAdminAISettings() {
    return this.get("v2/admin/ai_settings");
  }

  static updateAdminAISettings(payload) {
    return this.put("v2/admin/ai_settings", payload);
  }

  static testAdminAIConnection() {
    return this.post("v2/admin/ai_settings/test", {});
  }
}
