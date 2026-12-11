const ADMIN_TOKEN_KEY = 'emotiq_super_admin_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getAdminToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
}

export function setAdminToken(token) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getAdminToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = `${API_BASE}${path}`;
  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Backend API unreachable. Set VITE_API_URL to your deployed backend URL.'
    );
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const adminApi = {
  login: (email, password) =>
    request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request('/api/admin/me'),
  getOverview: () => request('/api/admin/overview'),

  getUsers: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.role) qs.set('role', params.role);
    if (params.status) qs.set('status', params.status);
    return request(`/api/admin/users?${qs.toString()}`);
  },
  updateUser: (id, payload) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),

  getEmotions: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.mood) qs.set('mood', params.mood);
    if (params.source) qs.set('source', params.source);
    return request(`/api/admin/emotions?${qs.toString()}`);
  },
  deleteEmotion: (id) => request(`/api/admin/emotions/${id}`, { method: 'DELETE' }),

  getSaved: (type = '') =>
    request(`/api/admin/saved${type ? `?type=${encodeURIComponent(type)}` : ''}`),
  deleteSaved: (id) => request(`/api/admin/saved/${id}`, { method: 'DELETE' }),

  getAiLogs: () => request('/api/admin/ai-logs'),
  previewRecommendations: (payload) =>
    request('/api/admin/recommendations/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
