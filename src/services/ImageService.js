import BaseService from "./BaseService";

class ImageService extends BaseService {
  static getImages(params = {}) {
    return this.get("v2/images/bank", { params });
  }
}

export default ImageService;
