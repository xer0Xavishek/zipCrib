import api from './index';

export async function getBookingMessagesApi(bookingId, after = null) {
  const params = after ? { after } : {};
  const { data } = await api.get(`/api/disputes/booking/${bookingId}/messages`, { params });
  return data;
}

export async function postBookingMessageApi(bookingId, payload) {
  const { data } = await api.post(`/api/disputes/booking/${bookingId}/messages`, payload);
  return data;
}

export async function getBookingIncidentsApi(bookingId) {
  const { data } = await api.get(`/api/disputes/booking/${bookingId}/incidents`);
  return data;
}

export async function createBookingIncidentApi(bookingId, payload) {
  const { data } = await api.post(`/api/disputes/booking/${bookingId}/incidents`, payload);
  return data;
}
