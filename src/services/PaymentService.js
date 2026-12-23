import BaseService from "./BaseService";

class PaymentService extends BaseService {
  static createCheckoutSession(params) {
    return this.post("v2/payments/create-checkout-session", params);
  }

  static getPlans() {
    return this.get("v2/payments/plans");
  }

  static getSubscription() {
    return this.get("v2/payments/subscription");
  }

  static cancelSubscription() {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/payments/subscription/cancel"), {}, headers);
  }
}

export default PaymentService;
