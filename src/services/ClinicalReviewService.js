import BaseService from "./BaseService";

const STATUSES = ["pending", "published", "rejected"];

export default class ClinicalReviewService extends BaseService {
  static async listAllCases(status) {
    const fetchPage = (page) =>
      this.get("clinical_cases", { params: { status, page, per_page: 100 } });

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
    return this.get("v2/admin/clinical_cases/review_summary");
  }

  static async getReviewCounts() {
    const entries = await Promise.all(STATUSES.map(async (status) => {
      const response = await this.get("clinical_cases", { params: { status, page: 1, per_page: 1 } });
      return [status, Number(response.data?.total_entries) || 0];
    }));
    return Object.fromEntries(entries);
  }

  static getCase(id) {
    return this.get(`clinical_cases/${id}`);
  }

  static getCategories() {
    return this.get("categories");
  }

  static saveCorrectAnswers(caseId, questions, selections, moderationNotes) {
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

    return this.put(
      `clinical_cases/${caseId}`,
      { clinical_case: clinicalCase }
    );
  }

  static saveModerationNotes(caseId, moderationNotes) {
    return this.put(
      `clinical_cases/${caseId}`,
      { clinical_case: { moderation_notes: String(moderationNotes || "").trim() } }
    );
  }

  static reopenCase(id) {
    return this.put(
      `clinical_cases/${id}`,
      { clinical_case: { status: "pending" } }
    );
  }

  static approveCase(id) {
    return this.post(`v2/admin/contributions/${id}/approve`, {});
  }

  static rejectCase(id, rejectionReason) {
    return this.post(
      `v2/admin/contributions/${id}/reject`,
      { rejection_reason: String(rejectionReason || "").trim() }
    );
  }
}
