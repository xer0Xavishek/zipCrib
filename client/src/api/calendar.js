import api from './index';

export async function getCalendarStatusApi() {
  const { data } = await api.get('/api/calendar/status');
  return data;
}

export async function disconnectCalendarApi() {
  const { data } = await api.post('/api/calendar/disconnect');
  return data;
}

export async function getListingSlotsApi(listingId) {
  const { data } = await api.get(`/api/calendar/slots/listing/${listingId}`);
  return data;
}

export async function getMySlotsApi() {
  const { data } = await api.get('/api/calendar/slots/mine');
  return data;
}

export async function createSlotApi(payload) {
  const { data } = await api.post('/api/calendar/slots', payload);
  return data;
}

export async function updateSlotApi(slotId, payload) {
  const { data } = await api.patch(`/api/calendar/slots/${slotId}`, payload);
  return data;
}

export async function deleteSlotApi(slotId) {
  const { data } = await api.delete(`/api/calendar/slots/${slotId}`);
  return data;
}

export async function getUpcomingHandoversApi() {
  const { data } = await api.get('/api/calendar/upcoming');
  return data;
}

export async function rescheduleHandoverApi(bookingId, payload) {
  const { data } = await api.patch(`/api/calendar/bookings/${bookingId}/reschedule`, payload);
  return data;
}

export async function syncBookingCalendarApi(bookingId) {
  const { data } = await api.post(`/api/calendar/bookings/${bookingId}/sync`);
  return data;
}
