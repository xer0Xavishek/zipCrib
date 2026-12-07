import api from './index';

export async function createCheckoutSessionApi(bookingId) {
  const { data } = await api.post('/api/payments/checkout', { bookingId });
  return data;
}

export async function verifyPaymentSessionApi(sessionId) {
  const { data } = await api.get(`/api/payments/verify-session/${encodeURIComponent(sessionId)}`);
  return data;
}

export async function getBookingPaymentApi(bookingId) {
  const { data } = await api.get(`/api/payments/booking/${bookingId}`);
  return data;
}

export async function settleDepositApi(bookingId, payload) {
  const { data } = await api.post(`/api/payments/booking/${bookingId}/settle-deposit`, payload);
  return data;
}
