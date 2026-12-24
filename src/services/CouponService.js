import BaseService from "./BaseService";

class CouponService extends BaseService {
  static getCoupons() {
    return this.get("v2/coupons/me");
  }

  static validateCoupon(code, planId = "premium_monthly") {
    return this.post("v2/coupons/validate", { code, plan_id: planId });
  }
}

export default CouponService;
