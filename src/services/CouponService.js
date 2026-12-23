import BaseService from "./BaseService";

class CouponService extends BaseService {
  static getCoupons() {
    return this.get("v2/coupons/me");
  }
}

export default CouponService;
