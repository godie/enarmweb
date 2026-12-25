import BaseService from "./BaseService";

export default class LeaderboardService extends BaseService {
  static getNationalLeaderboard() {
    return this.get("v2/leaderboard/national");
  }
}
