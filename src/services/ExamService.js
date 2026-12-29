import BaseService from "./BaseService";

export const CATEGORIES_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedCategoriesResponse = null;
let cachedCategoriesAt = 0;
let inFlightCategoriesPromise = null;

const isCategoriesCacheValid = () => (
  cachedCategoriesResponse !== null && (Date.now() - cachedCategoriesAt) < CATEGORIES_CACHE_TTL_MS
);

export const clearCategoriesCache = () => {
  cachedCategoriesResponse = null;
  cachedCategoriesAt = 0;
  inFlightCategoriesPromise = null;
};

export default class ExamService extends BaseService {
  static clearCategoriesCache() {
    clearCategoriesCache();
  }
  static NO_CLINICAL_CASES_MESSAGE = 'No clinical cases available';
  static getExams(page, categoryId, perPage) {
    const params = {};
    if (page !== undefined && page !== null) params.page = page;
    if (categoryId) params.category_id = categoryId;
    if (perPage) params.per_page = perPage;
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

  static reviewExamAnswerKeys(examId) {
    return this.get(`exams/${examId}/review_answer_keys`);
  }

  static confirmExamAnswerKeys(examId, confirmations) {
    return this.post(`exams/${examId}/confirm_answer_keys`, { confirmations });
  }

  static getCaso(clinicCaseId) {
    return this.get(`clinical_cases/${clinicCaseId}`);
  }

  static loadCategories({ forceRefresh = false } = {}) {
    if (!forceRefresh && isCategoriesCacheValid()) {
      return Promise.resolve(cachedCategoriesResponse);
    }

    if (!forceRefresh && inFlightCategoriesPromise) {
      return inFlightCategoriesPromise;
    }

    const request = this.get("categories")
      .then((response) => {
        if (inFlightCategoriesPromise === request) {
          cachedCategoriesResponse = response;
          cachedCategoriesAt = Date.now();
          inFlightCategoriesPromise = null;
        }
        return response;
      })
      .catch((error) => {
        if (inFlightCategoriesPromise === request) {
          inFlightCategoriesPromise = null;
        }
        throw error;
      });

    inFlightCategoriesPromise = request;
    return request;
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
    return this.upsert("categories", category.id, { category }).then((response) => {
      clearCategoriesCache();
      return response;
    });
  }

  static getCategory(id) {
    return this.get(`categories/${id}`);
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

  static getErrorSummary({ offset, limit } = {}) {
    const params = {};
    if (offset !== undefined && offset !== null) params.offset = offset;
    if (limit !== undefined && limit !== null) params.limit = limit;
    if (Object.keys(params).length > 0) {
      return this.get("v2/errors/summary", { params });
    }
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