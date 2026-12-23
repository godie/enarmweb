import BaseService from "./BaseService";

// Moderación de contribuciones: status + moderation_notes + rejection_reason (enarmapi#190).
export default class CaseModerationService extends BaseService {
  static moderateCase(id, attrs) {
    return this.patch(`clinical_cases/${id}`, { clinical_case: attrs });
  }
}
