import BaseService from "./BaseService";

export default class FeatureService extends BaseService {
  static getFeatures() {
    return this.get("v2/features");
  }
}
