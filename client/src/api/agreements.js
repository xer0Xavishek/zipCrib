import api from './index';

export async function getBookingAgreementApi(bookingId) {
  const { data } = await api.get(`/api/agreements/booking/${bookingId}`);
  return data;
}

export async function generateAgreementApi(bookingId, languageMode = 'both') {
  const { data } = await api.post(`/api/agreements/booking/${bookingId}/generate`, { languageMode });
  return data;
}

export async function updateAgreementDraftApi(bookingId, payload) {
  const { data } = await api.patch(`/api/agreements/booking/${bookingId}`, payload);
  return data;
}

export async function acceptAgreementApi(bookingId) {
  const { data } = await api.patch(`/api/agreements/booking/${bookingId}/accept`);
  return data;
}
