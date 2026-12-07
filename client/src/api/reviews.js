import api from './index';

export async function createReviewApi(payload) {
  const { data } = await api.post('/api/reviews', payload);
  return data;
}

export async function getListingReviewsApi(listingId) {
  const { data } = await api.get(`/api/reviews/listing/${listingId}`);
  return data;
}

export async function getBookingReviewsApi(bookingId) {
  const { data } = await api.get(`/api/reviews/booking/${bookingId}`);
  return data;
}

export async function getUserReviewsApi(userId) {
  const { data } = await api.get(`/api/reviews/user/${userId}`);
  return data;
}
