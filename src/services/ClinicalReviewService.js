import axios from "axios";
import BaseService from "./BaseService";

const STATUSES = ["pending", "published", "rejected"];

export default class ClinicalReviewService extends BaseService {
  static async listAllCases(status) {
    const fetchPage = (page) => {
      const headers = { ...this.getHeaders(), params: { status, page, per_page: 100 } };
      return axios.get(BaseService.getURL("clinical_cases"), headers);
    };

    const first = await fetchPage(1);
    const data = first.data || {};
    let cases = Array.isArray(data.clinical_cases) ? data.clinical_cases : [];
    const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : 100;
    const total = Number(data.total_entries) || cases.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));

    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2))
      );
      rest.forEach((response) => {
        const pageCases = response.data?.clinical_cases;
        if (Array.isArray(pageCases)) cases = cases.concat(pageCases);
      });
    }

    return cases;
  }

  static getReviewSummary() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/admin/clinical_cases/review_summary"), headers);
  }

  static async getReviewCounts() {
    const entries = await Promise.all(STATUSES.map(async (status) => {
      const headers = { ...this.getHeaders(), params: { status, page: 1, per_page: 1 } };
      const response = await axios.get(BaseService.getURL("clinical_cases"), headers);
      return [status, Number(response.data?.total_entries) || 0];
    }));
    return Object.fromEntries(entries);
  }

  static getCase(id) {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL(`clinical_cases/${id}`), headers);
  }

  static getCategories() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("categories"), headers);
  }

  static saveCorrectAnswers(caseId, questions, selections, moderationNotes) {
    const headers = this.getHeaders();
    const questionsAttributes = questions.map((question) => {
      const selectedId = selections[String(question.id)];
      const answers = Array.isArray(question.answers) ? question.answers : [];
      const others = answers
        .filter((answer) => String(answer.id) !== String(selectedId))
        .map((answer) => ({ id: answer.id, is_correct: false }));
      const selected = answers.find((answer) => String(answer.id) === String(selectedId));
      return {
        id: question.id,
        answers_attributes: selected
          ? [...others, { id: selected.id, is_correct: true }]
          : others,
      };
    });

    const clinicalCase = { questions_attributes: questionsAttributes };
    const trimmedNotes = String(moderationNotes || "").trim();
    if (trimmedNotes) {
      clinicalCase.moderation_notes = trimmedNotes;
    }

    return axios.put(
      BaseService.getURL(`clinical_cases/${caseId}`),
      { clinical_case: clinicalCase },
      headers
    );
  }

  static saveModerationNotes(caseId, moderationNotes) {
    const headers = this.getHeaders();
    return axios.put(
      BaseService.getURL(`clinical_cases/${caseId}`),
      { clinical_case: { moderation_notes: String(moderationNotes || "").trim() } },
      headers
    );
  }

  static reopenCase(id) {
    const headers = this.getHeaders();
    return axios.put(
      BaseService.getURL(`clinical_cases/${id}`),
      { clinical_case: { status: "pending" } },
      headers
    );
  }

  static approveCase(id) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL(`v2/admin/contributions/${id}/approve`), {}, headers);
  }

  static rejectCase(id, rejectionReason) {
    const headers = this.getHeaders();
    return axios.post(
      BaseService.getURL(`v2/admin/contributions/${id}/reject`),
      { rejection_reason: String(rejectionReason || "").trim() },
      headers
    );
  }
}
