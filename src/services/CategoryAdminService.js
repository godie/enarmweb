import BaseService from "./BaseService";
import ExamService from "./ExamService";

// Admin mutations for categories require current_password (enarmapi#191).
export default class CategoryAdminService extends BaseService {
  static createCategory(category, currentPassword) {
    return this.post("categories", {
      category,
      current_password: currentPassword,
    }).then((response) => {
      ExamService.clearCategoriesCache();
      return response;
    });
  }

  static updateCategory(id, category, currentPassword) {
    return this.put(`categories/${id}`, {
      category,
      current_password: currentPassword,
    }).then((response) => {
      ExamService.clearCategoriesCache();
      return response;
    });
  }

  static deleteCategory(id, currentPassword) {
    return this.delete(`categories/${id}`, {
      data: { current_password: currentPassword },
    }).then((response) => {
      ExamService.clearCategoriesCache();
      return response;
    });
  }
}
