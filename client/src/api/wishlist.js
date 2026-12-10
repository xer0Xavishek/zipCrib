import api from './index';

export async function getWishlistApi() {
  const { data } = await api.get('/api/wishlist');
  return data;
}

export async function toggleWishlistApi(listingId) {
  const { data } = await api.post(`/api/wishlist/${listingId}`);
  return data;
}

export async function removeWishlistApi(listingId) {
  const { data } = await api.delete(`/api/wishlist/${listingId}`);
  return data;
}

export async function compareListingsApi(ids = [], coords = null) {
  const params = { ids: ids.join(',') };
  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
    params.lat = coords.lat;
    params.lng = coords.lng;
  }
  const { data } = await api.get('/api/wishlist/compare', { params });
  return data;
}

export async function getSavedSearchesApi() {
  const { data } = await api.get('/api/saved-searches');
  return data;
}

export async function createSavedSearchApi(payload) {
  const { data } = await api.post('/api/saved-searches', payload);
  return data;
}

export async function updateSavedSearchApi(id, payload) {
  const { data } = await api.patch(`/api/saved-searches/${id}`, payload);
  return data;
}

export async function deleteSavedSearchApi(id) {
  const { data } = await api.delete(`/api/saved-searches/${id}`);
  return data;
}
