import api from './index';

export async function getNotificationsApi(params = {}) {
  const { data } = await api.get('/api/notifications', { params });
  return data;
}

export async function markNotificationReadApi(id) {
  const { data } = await api.patch(`/api/notifications/${id}/read`);
  return data;
}

export async function markAllNotificationsReadApi() {
  const { data } = await api.patch('/api/notifications/read-all');
  return data;
}

export async function getNotificationPreferencesApi() {
  const { data } = await api.get('/api/notifications/preferences');
  return data;
}

export async function updateNotificationPreferencesApi(preferences) {
  const { data } = await api.patch('/api/notifications/preferences', { preferences });
  return data;
}
