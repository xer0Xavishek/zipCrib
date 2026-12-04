import api from './index';

export async function analyzeListingPhotosApi(payload) {
  const { data } = await api.post('/api/ai/analyze-listing', payload);
  return data;
}

export async function runMatchmakerApi({ query, language = 'both' }) {
  const { data } = await api.post('/api/ai/matchmaker', { query, language });
  return data;
}
