import BaseService from "./BaseService";

export default class ExamService extends BaseService {
  static NO_CLINICAL_CASES_MESSAGE = 'No clinical cases available';
  static getExams(page, categoryId) {
    const params = categoryId ? { page, category_id: categoryId } : { page };
    return this.get("exams", { params });
  }

  static getClinicalCases(page, params = {}) {
    return this.get("clinical_cases", { params: { page, ...params } });
  }

  static getExam(id) {
    return this.get(`exams/${id}`);
  }

  static saveExam(exam) {
    return this.upsert("exams", exam.id, { exam });
  }

  static deleteExam(id) {
    return this.delete(`exams/${id}`);
  }

  static getQuestions(clinicCaseId) {
    return this.getCaso(clinicCaseId);
  }

  static getCaso(clinicCaseId) {
    return this.get(`clinical_cases/${clinicCaseId}`);
  }

  static loadCategories() {
    return this.get("categories");
  }

  static saveCaso(caso) {
    const { id } = caso;
    if (id > 0) {
      delete caso.id;
    }
    return this.upsert(
      "clinical_cases",
      id,
      { clinical_case: caso },
      { headers: { "Content-Type": "application/json", accept: "application/json" } }
    );
  }

  static sendAnswers(playerAnswers) {
    return this.upsert("user_answers", playerAnswers.id, playerAnswers);
  }

  static saveCategory(category) {
    // Backend exige params.require(:category); sin envolver, el form V1 siempre fallaba.
    return this.upsert("categories", category.id, { category });
  }

  static getCategory(id) {
    return this.get(`categories/${id}`);
  }

  /**
   * Propose for Backend: The clinical_cases endpoint should support filtering by category_id.
   * If not implemented, clinical_cases#index should be updated to:
   * @example
   * def index
   *   @clinical_cases = ClinicalCase.all
   *   @clinical_cases = @clinical_cases.where(category_id: params[:category_id]) if params[:category_id].present?
   *   ...
   * end
   */
  static getClinicalCasesByCategory(categoryId) {
    return this.get("clinical_cases", { params: { category_id: categoryId } });
  }

  /**
   * Sugerencia para Backend: Agregar endpoint que devuelva las contribuciones del usuario actual.
   * GET /users/me/contributions
   */
  static getUserContributions() {
    return this.get("users/me/contributions");
  }

  static saveQuestion(question) {
    return this.upsert("questions", question.id, { question });
  }

  static getAllQuestions(params = {}) {
    return this.get("questions", { params });
  }

  static getQuestion(id) {
    return this.get(`questions/${id}`);
  }

  static deleteQuestion(id) {
    return this.delete(`questions/${id}`);
  }

  static deleteClinicalCase(id) {
    return this.delete(`clinical_cases/${id}`);
  }

  static updateCaseStatus(id, status) {
    return this.patch(`clinical_cases/${id}`, { clinical_case: { status } });
  }

  static getCategoryClinicalCases(categoryId, page) {
    return this.get(`categories/${categoryId}/clinical_cases`, {
      params: page ? { page } : {},
    });
  }

  static getUserAnswers() {
    return this.get("user_answers");
  }

  static getErrorSummary() {
    return this.get("v2/errors/summary");
  }

  // Load a random clinical case (optionally filtered by category_id)
  static async loadRandomCaso(categoryId) {
    const params = categoryId ? { page: 1, category_id: categoryId } : { page: 1 };
    const res = await this.get("clinical_cases", { params });
    const cases = res.data?.clinical_cases || [];
    if (cases.length === 0) {
      throw new Error(ExamService.NO_CLINICAL_CASES_MESSAGE);
    }
    const randomIndex = Math.floor(Math.random() * Math.min(cases.length, 10));
    const randomCase = cases[randomIndex];
    // Return full case details
    return this.getCaso(randomCase.id);
  }

}