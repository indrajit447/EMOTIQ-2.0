const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/api/auth/refresh`, {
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
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
]);

async function request(path, options = {}, hasRetried = false) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const fetchOpts = {
    ...options,
    headers,
    credentials: 'include',
  };
  if (!fetchOpts.signal && typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
    fetchOpts.signal = AbortSignal.timeout(15000);
  }

  const res = await fetch(`${API_BASE}${path}`, fetchOpts);

  if (res.status === 401 && !hasRetried && !SKIP_REFRESH_PATHS.has(path)) {
    const cloned = res.clone();
    const errPayload = await cloned.json().catch(() => null);
    if (!errPayload || errPayload.canRefresh !== false) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return request(path, options, true);
      }
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Backend API unreachable. If running on Cloudflare, deploy the backend and set VITE_API_URL.'
    );
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  logoutAll: () => request('/api/auth/logout-all', { method: 'POST' }),
  getSessions: () => request('/api/auth/sessions'),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload) =>
    request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/api/auth/me'),

  getEmotions: () => request('/api/emotions'),
  saveEmotion: (payload) =>
    request('/api/emotions', { method: 'POST', body: JSON.stringify(payload) }),

  getRecommendations: (mood, intent = 'match', page = 1, query = '') =>
    request(
      `/api/recommendations?mood=${encodeURIComponent(mood)}&intent=${encodeURIComponent(intent)}&page=${encodeURIComponent(page)}&query=${encodeURIComponent(query)}`
    ),

  getSaved: () => request('/api/saved'),
  saveItem: (payload) =>
    request('/api/saved', { method: 'POST', body: JSON.stringify(payload) }),
  removeSaved: (id) => request(`/api/saved/${id}`, { method: 'DELETE' }),

  getAiHistory: () => request('/api/ai/history'),
  clearAiHistory: () => request('/api/ai/history', { method: 'DELETE' }),
  askAiSuggest: (payload) =>
    request('/api/ai/suggest', { method: 'POST', body: JSON.stringify(payload) }),
};
