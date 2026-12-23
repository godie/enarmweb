import BaseService from "./BaseService";

export default class LeaderboardService extends BaseService {
  static getTopUsers() {
    return this.get("leaderboard");
  }

  static getNationalLeaderboard() {
    return this.get("v2/leaderboard/national");
  }
}
