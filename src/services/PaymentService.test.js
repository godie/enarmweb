import { describe, it, expect, vi } from 'vitest';
import PaymentService from './PaymentService';
import axios from 'axios';
import Auth from '../modules/Auth';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('PaymentService', () => {
  it('calls createCheckoutSession with correct params', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.post.mockResolvedValue({ data: { url: 'https://stripe.com' } });

    const params = { planId: 'premium' };
    const response = await PaymentService.createCheckoutSession(params);

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('v2/payments/create-checkout-session'),
      params,
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.url).toBe('https://stripe.com');
  });

  it('calls getPlans on v2/payments/plans with auth header', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.get.mockResolvedValue({ data: { plans: [{ id: 'premium_monthly' }] } });

    const response = await PaymentService.getPlans();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/payments/plans'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.plans[0].id).toBe('premium_monthly');
  });

  it('calls cancelSubscription on v2/payments/subscription/cancel with auth header', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.post.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: { id: 1, status: 'active', cancel_at_period_end: true }
      }
    });

    const response = await PaymentService.cancelSubscription();

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('v2/payments/subscription/cancel'),
      {},
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.subscription.cancel_at_period_end).toBe(true);
  });

  it('calls createBillingPortalSession on v2/payments/billing-portal-session with auth header', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.post.mockResolvedValue({ data: { url: 'https://billing.stripe.com/p/session/bps_1' } });

    const response = await PaymentService.createBillingPortalSession();

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('v2/payments/billing-portal-session'),
      {},
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.url).toBe('https://billing.stripe.com/p/session/bps_1');
  });

  it('calls getInvoices on v2/payments/invoices with auth header', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.get.mockResolvedValue({ data: { invoices: [{ id: 'in_1', status: 'paid' }] } });

    const response = await PaymentService.getInvoices();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/payments/invoices'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.invoices[0].id).toBe('in_1');
  });
});
