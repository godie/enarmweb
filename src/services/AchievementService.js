import BaseService from "./BaseService";

export default class AchievementService extends BaseService {
  static getAchievements() {
    return this.get("achievements");
  }

  static createAchievement(achievement) {
    return this.post("achievements", { achievement });
  }

  static updateAchievement(id, achievement) {
    return this.put(`achievements/${id}`, { achievement });
  }

  static deleteAchievement(id) {
    return this.delete(`achievements/${id}`);
  }
}
