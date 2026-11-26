import api from './index';

export async function searchPlacesApi(q) {
  const { data } = await api.get('/api/geo/search', { params: { q } });
  return data;
}

export async function reverseGeocodeApi(lat, lng) {
  const { data } = await api.get('/api/geo/reverse', { params: { lat, lng } });
  return data;
}
