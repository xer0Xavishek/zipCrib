import api from './index';

export async function getEarningsDashboardApi() {
  const { data } = await api.get('/api/earnings/dashboard');
  return data;
}

export async function getSeasonalSuggestionsApi() {
  const { data } = await api.get('/api/earnings/seasonal-suggestions');
  return data;
}

export async function requestPayoutApi(payload) {
  const { data } = await api.post('/api/earnings/payouts', payload);
  return data;
}
