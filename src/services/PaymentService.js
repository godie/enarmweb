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
    return this.post("v2/payments/subscription/cancel", {});
  }

  static createBillingPortalSession() {
    return this.post("v2/payments/billing-portal-session", {});
  }

  static getInvoices() {
    return this.get("v2/payments/invoices");
  }
}

export default PaymentService;
