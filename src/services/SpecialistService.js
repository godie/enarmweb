import BaseService from "./BaseService";

export default class SpecialistService extends BaseService {
  static getSpecialists() {
    return this.get("specialists");
  }

  static getSpecialist(id) {
    return this.get(`specialists/${id}`);
  }
}
