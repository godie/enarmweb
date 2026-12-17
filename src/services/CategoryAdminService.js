import axios from "axios";
import BaseService from "./BaseService";

// Admin mutations for categories require current_password (enarmapi#191).
export default class CategoryAdminService extends BaseService {
  static createCategory(category, currentPassword) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("categories"), {
      category,
      current_password: currentPassword,
    }, headers);
  }

  static updateCategory(id, category, currentPassword) {
    const headers = this.getHeaders();
    return axios.put(BaseService.getURL(`categories/${id}`), {
      category,
      current_password: currentPassword,
    }, headers);
  }

  static deleteCategory(id, currentPassword) {
    const headers = this.getHeaders();
    return axios.delete(BaseService.getURL(`categories/${id}`), {
      ...headers,
      data: { current_password: currentPassword },
    });
  }
}
