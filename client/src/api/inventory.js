import api from './index';

export async function uploadInventoryPhotoApi(imageDataUrl) {
  const { data } = await api.post('/api/inventory/photos', { imageDataUrl });
  return data;
}

export async function getBookingInventoryApi(bookingId) {
  const { data } = await api.get(`/api/inventory/booking/${bookingId}`);
  return data;
}

export async function createInventoryLogApi(bookingId, payload) {
  const { data } = await api.post(`/api/inventory/booking/${bookingId}/logs`, payload);
  return data;
}

export async function confirmInventoryLogApi(logId, payload = {}) {
  const { data } = await api.patch(`/api/inventory/logs/${logId}/confirm`, payload);
  return data;
}

export async function verifyQrReceiptApi(qrToken) {
  const { data } = await api.get(`/api/inventory/verify/${qrToken}`);
  return data;
}

export async function createReturnParcelApi(bookingId, payload) {
  const { data } = await api.post(`/api/inventory/booking/${bookingId}/returns`, payload);
  return data;
}

export async function updateReturnStatusApi(parcelId, payload) {
  const { data } = await api.patch(`/api/inventory/returns/${parcelId}/status`, payload);
  return data;
}
