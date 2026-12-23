import BaseService from "./BaseService";

export default class UserExamService extends BaseService {
  static getUserExams() {
    return this.get("user_exams");
  }

  static getUserExam(id) {
    return this.get(`user_exams/${id}`);
  }

  static startExam(examId) {
    return this.post("user_exams", { exam_id: examId });
  }

  static completeExam(userExamId, answers) {
    return this.put(`user_exams/${userExamId}`, { answers });
  }
}
