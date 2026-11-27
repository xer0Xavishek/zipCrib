import api from './index';

export async function getMyListingsApi(params = {}) {
  const { data } = await api.get('/api/listings/mine', { params });
  return data;
}

export async function getListingByIdApi(id) {
  const { data } = await api.get(`/api/listings/${id}`);
  return data;
}

export async function uploadListingPhotoApi(imageDataUrl) {
  const { data } = await api.post('/api/listings/photos', { imageDataUrl });
  return data;
}

export async function createListingApi(payload) {
  const { data } = await api.post('/api/listings', payload);
  return data;
}

export async function updateListingApi(id, payload) {
  const { data } = await api.put(`/api/listings/${id}`, payload);
  return data;
}

export async function archiveListingApi(id) {
  const { data } = await api.patch(`/api/listings/${id}/archive`);
  return data;
}

export async function deleteListingApi(id) {
  const { data } = await api.delete(`/api/listings/${id}`);
  return data;
}

export async function searchListingsApi(params = {}) {
  const { data } = await api.get('/api/listings/search', { params });
  return data;
}
