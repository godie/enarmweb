import axios from "axios";
import BaseService from "./BaseService";

// Admin mutations for categories require current_password (enarmapi#191).
export default class CategoryAdminService extends BaseService {
  static saveCategory(category, currentPassword) {
    const headers = this.getHeaders();
    const body = currentPassword ? { category, current_password: currentPassword } : { category };
    if (category.id > 0) {
      return axios.put(BaseService.getURL(`categories/${category.id}`), body, headers);
    }
    return axios.post(BaseService.getURL("categories"), body, headers);
  }

  static deleteCategory(id, currentPassword) {
    const headers = this.getHeaders();
    return axios.delete(BaseService.getURL(`categories/${id}`), {
      ...headers,
      data: { current_password: currentPassword },
    });
  }
}
