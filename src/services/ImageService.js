import axios from "axios";
import BaseService from "./BaseService";

class ImageService extends BaseService {
  static getImages(params = {}) {
    const headers = this.getHeaders();
    headers.params = params;
    return axios.get(BaseService.getURL("v2/images/bank"), headers);
  }
}

export default ImageService;
