import api from './index';

export async function signupApi(payload) {
  const { data } = await api.post('/api/auth/signup', payload);
  return data;
}

export async function loginApi(payload) {
  const { data } = await api.post('/api/auth/login', payload);
  return data;
}

export async function logoutApi() {
  const { data } = await api.post('/api/auth/logout');
  return data;
}

export async function getMeApi() {
  const { data } = await api.get('/api/auth/me');
  return data;
}

export async function updateProfileApi(payload) {
  const { data } = await api.put('/api/auth/me', payload);
  return data;
}

export async function changePasswordApi(payload) {
  const { data } = await api.put('/api/auth/password', payload);
  return data;
}

/**
 * Builds the backend URL that starts the Google OAuth 2.0 redirect flow.
 * Must be a full browser navigation (not an axios XHR) so Google can redirect.
 */
export function getGoogleAuthUrl(role = 'brand') {
  const base = import.meta.env.VITE_API_URL || '';
  return `${base}/api/auth/google?role=${encodeURIComponent(role)}`;
}
