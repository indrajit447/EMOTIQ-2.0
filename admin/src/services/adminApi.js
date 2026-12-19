const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

let refreshPromise = null;

async function refreshAdminSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/api/admin/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const SKIP_REFRESH_PATHS = new Set([
  '/api/admin/login',
  '/api/admin/2fa/verify-login',
  '/api/admin/refresh',
]);

async function request(path, options = {}, hasRetried = false) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !hasRetried && !SKIP_REFRESH_PATHS.has(path)) {
    const refreshed = await refreshAdminSession();
    if (refreshed) {
      return request(path, options, true);
    }
  }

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
  verify2faLogin: (code) =>
    request('/api/admin/2fa/verify-login', { method: 'POST', body: JSON.stringify({ code }) }),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (payload) =>
    request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/admin/logout', { method: 'POST' }),
  setup2fa: () => request('/api/admin/2fa/setup', { method: 'POST' }),
  enable2fa: (code) =>
    request('/api/admin/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
  disable2fa: (password, code) =>
    request('/api/admin/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({ password, code }),
    }),
  me: () => request('/api/admin/me'),
  getOverview: () => request('/api/admin/overview'),

  getUsers: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.role) qs.set('role', params.role);
    if (params.status) qs.set('status', params.status);
    return request(`/api/admin/users?${qs.toString()}`);
  },
  getUserById: (id) => request(`/api/admin/users/${encodeURIComponent(id)}`),
  updateUser: (id, payload) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
  getUserSessions: (id) => request(`/api/admin/users/${id}/sessions`),
  revokeUserSessions: (id) =>
    request(`/api/admin/users/${id}/revoke-sessions`, { method: 'POST' }),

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
