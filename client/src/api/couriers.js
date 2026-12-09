import api from './index';

export async function listCouriersApi() {
  const { data } = await api.get('/api/couriers');
  return data;
}

export async function estimateCourierCostsApi(payload) {
  const { data } = await api.post('/api/couriers/estimate', payload);
  return data;
}
