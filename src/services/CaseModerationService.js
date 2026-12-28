import BaseService from "./BaseService";

// Moderación de contribuciones: casos clínicos y preguntas enviadas por jugadores.
export default class CaseModerationService extends BaseService {
  static moderateCase(id, attrs) {
    return this.patch(`clinical_cases/${id}`, { clinical_case: attrs });
  }

  static getPendingQuestionContributions() {
    return this.get("v2/admin/question_contributions/pending");
  }

  static approveQuestionContribution(id, correctAnswerId) {
    return this.post(`v2/admin/question_contributions/${id}/approve`, {
      correct_answer_id: correctAnswerId,
    });
  }

  static rejectQuestionContribution(id, rejectionReason) {
    return this.post(`v2/admin/question_contributions/${id}/reject`, {
      rejection_reason: rejectionReason,
    });
  }
}
