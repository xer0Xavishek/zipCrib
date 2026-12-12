import api from './index';

export async function getBookingInvoicesApi(bookingId) {
  const { data } = await api.get(`/api/invoices/booking/${bookingId}`);
  return data;
}

export async function getMyInvoicesApi(params = {}) {
  const { data } = await api.get('/api/invoices/mine', { params });
  return data;
}

export async function getInvoiceByIdApi(invoiceId) {
  const { data } = await api.get(`/api/invoices/${invoiceId}`);
  return data;
}

export async function generateBookingInvoiceApi(bookingId, payload = {}) {
  const { data } = await api.post(`/api/invoices/booking/${bookingId}/generate`, payload);
  return data;
}

export async function updateInvoiceLateFeeRuleApi(invoiceId, payload) {
  const { data } = await api.patch(`/api/invoices/${invoiceId}/late-fee-rule`, payload);
  return data;
}

export async function createInvoiceCheckoutApi(invoiceId) {
  const { data } = await api.post(`/api/invoices/${invoiceId}/checkout`);
  return data;
}

export async function verifyInvoiceSessionApi(sessionId) {
  const { data } = await api.get(`/api/invoices/verify-session/${encodeURIComponent(sessionId)}`);
  return data;
}
