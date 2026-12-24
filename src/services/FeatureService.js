import axios from "axios";
import BaseService from "./BaseService";

export default class FeatureService extends BaseService {
  static getFeatures() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/features"), headers);
  }
}
