import api from './index';

export async function getAdminUsersApi(params = {}) {
  const { data } = await api.get('/api/admin/users', { params });
  return data;
}

export async function updateAdminUserStatusApi(userId, isSuspended) {
  const { data } = await api.patch(`/api/admin/users/${userId}/status`, { isSuspended });
  return data;
}

export async function getAdminListingsApi(params = {}) {
  const { data } = await api.get('/api/admin/listings', { params });
  return data;
}

export async function updateAdminListingStatusApi(listingId, payload) {
  const { data } = await api.patch(`/api/admin/listings/${listingId}/status`, payload);
  return data;
}

export async function getAdminReviewsApi(params = {}) {
  const { data } = await api.get('/api/admin/reviews', { params });
  return data;
}

export async function moderateAdminReviewApi(reviewId, payload) {
  const { data } = await api.patch(`/api/admin/reviews/${reviewId}/moderate`, payload);
  return data;
}

export async function getAdminCouriersApi() {
  const { data } = await api.get('/api/admin/couriers');
  return data;
}

export async function createAdminCourierApi(payload) {
  const { data } = await api.post('/api/admin/couriers', payload);
  return data;
}

export async function updateAdminCourierApi(courierId, payload) {
  const { data } = await api.patch(`/api/admin/couriers/${courierId}`, payload);
  return data;
}

export async function deleteAdminCourierApi(courierId) {
  const { data } = await api.delete(`/api/admin/couriers/${courierId}`);
  return data;
}

export async function getAdminDisputesApi(params = {}) {
  const { data } = await api.get('/api/admin/disputes', { params });
  return data;
}

export async function resolveAdminDisputeApi(disputeId, payload) {
  const { data } = await api.patch(`/api/admin/disputes/${disputeId}/resolve`, payload);
  return data;
}
