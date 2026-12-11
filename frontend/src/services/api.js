const TOKEN_KEY = 'emotiq_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }

  return data;
}

export const api = {
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/api/auth/me'),

  getEmotions: () => request('/api/emotions'),
  saveEmotion: (payload) => request('/api/emotions', { method: 'POST', body: JSON.stringify(payload) }),

  getRecommendations: (mood, intent = 'match', page = 1, query = '') =>
    request(
      `/api/recommendations?mood=${encodeURIComponent(mood)}&intent=${encodeURIComponent(intent)}&page=${encodeURIComponent(page)}&query=${encodeURIComponent(query)}`
    ),

  getSaved: () => request('/api/saved'),
  saveItem: (payload) => request('/api/saved', { method: 'POST', body: JSON.stringify(payload) }),
  removeSaved: (id) => request(`/api/saved/${id}`, { method: 'DELETE' }),

  getAiHistory: () => request('/api/ai/history'),
  clearAiHistory: () => request('/api/ai/history', { method: 'DELETE' }),
  askAiSuggest: (payload) => request('/api/ai/suggest', { method: 'POST', body: JSON.stringify(payload) }),
};
