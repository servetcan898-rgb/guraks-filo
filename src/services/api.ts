import axios from 'axios';

const API_URL = '/api';

export function resolveAssetUrl(url: string | null | undefined): string {
  if (!url) return '';
  return String(url);
}

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('guraks_auth_token') || sessionStorage.getItem('guraks_auth_token');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err?.response?.status;
    const url: string = err?.config?.url || '';
    if (
      status === 401 &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/bootstrap') &&
      !url.includes('/opet/') &&
      !url.includes('/tracking/config')
    ) {
      localStorage.removeItem('guraks_auth_token');
      localStorage.removeItem('guraks_auth_user');
      sessionStorage.removeItem('guraks_auth_token');
      sessionStorage.removeItem('guraks_auth_user');
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

export default api;
