import api from './index';

export async function getFeaturedListingsApi() {
  const { data } = await api.get('/api/listings', { params: { featured: true, limit: 12 } });
  return data;
}

export async function estimateEarningsApi({ area, pricingUnit, sqFt }) {
  const { data } = await api.get('/api/listings/estimate-earnings', {
    params: { area, pricingUnit, sqFt },
  });
  return data;
}

export async function getSeasonalEventsApi() {
  const { data } = await api.get('/api/seasonal-events');
  return data;
}

export async function getCouriersApi() {
  const { data } = await api.get('/api/couriers');
  return data;
}
