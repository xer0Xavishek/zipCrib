import api from './index';

export async function createBookingApi(payload) {
  const { data } = await api.post('/api/bookings', payload);
  return data;
}

export async function getMyBookingsApi(params = {}) {
  const { data } = await api.get('/api/bookings/mine', { params });
  return data;
}

export async function getBookingByIdApi(id) {
  const { data } = await api.get(`/api/bookings/${id}`);
  return data;
}

export async function approveBookingApi(id) {
  const { data } = await api.patch(`/api/bookings/${id}/approve`);
  return data;
}

export async function rejectBookingApi(id, reason = '') {
  const { data } = await api.patch(`/api/bookings/${id}/reject`, { reason });
  return data;
}

export async function cancelBookingApi(id, reason = '') {
  const { data } = await api.patch(`/api/bookings/${id}/cancel`, { reason });
  return data;
}

export async function activateBookingApi(id) {
  const { data } = await api.patch(`/api/bookings/${id}/activate`);
  return data;
}

export async function completeBookingApi(id) {
  const { data } = await api.patch(`/api/bookings/${id}/complete`);
  return data;
}
