import axios from "axios";
import BaseService from "./BaseService";

class PaymentService extends BaseService {
  static createCheckoutSession(params) {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/payments/create-checkout-session"), params, headers);
  }

  static getPlans() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/payments/plans"), headers);
  }

  static getSubscription() {
    const headers = this.getHeaders();
    return axios.get(BaseService.getURL("v2/payments/subscription"), headers);
  }

  static cancelSubscription() {
    const headers = this.getHeaders();
    return axios.post(BaseService.getURL("v2/payments/subscription/cancel"), {}, headers);
  }
}

export default PaymentService;
