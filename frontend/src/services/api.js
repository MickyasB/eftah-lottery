// ─── ኤፍታህ Lottery API Service ────────────────────────────────────────────────

const TOKEN_STORAGE_KEY = 'eftah_token';
const SESSION_STORAGE_KEY = 'eftah_session';

function resolveApiBaseUrl() {
  try {
    const customUrl = typeof localStorage !== 'undefined' ? localStorage.getItem('eftah_api_url') : null;
    if (customUrl && customUrl.trim() !== '') {
      return customUrl.trim().replace(/\/$/, '');
    }
  } catch { /* noop */ }

  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && envUrl.trim() !== '') {
    return envUrl.trim().replace(/\/$/, '');
  }

  if (typeof window !== 'undefined') {
    const { hostname, port, protocol } = window.location;
    const isCapacitorNative = (
      window.Capacitor?.isNativePlatform?.() ||
      window.Capacitor !== undefined ||
      protocol === 'capacitor:' ||
      protocol === 'file:'
    );
    if (isCapacitorNative) {
      return 'http://10.141.36.142:5000';
    }
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && port === '5173') {
      return 'http://localhost:5000';
    }
  }

  // Same-origin in production when backend serves built frontend (e.g. cPanel Node.js App)
  return '';
}

export const API_BASE_URL = resolveApiBaseUrl();

export function setCustomApiUrl(url) {
  try {
    if (!url || !url.trim()) {
      localStorage.removeItem('eftah_api_url');
    } else {
      localStorage.setItem('eftah_api_url', url.trim().replace(/\/$/, ''));
    }
  } catch { /* noop */ }
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch { /* noop */ }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch { /* noop */ }
}

export function resolveAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const clean = rawUrl.trim();
  if (clean.startsWith('/uploads/')) {
    return `${API_BASE_URL}${clean}`;
  }
  return clean;
}

const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('eftah_lottery_sync') : null;

export function notifySync(type = 'UPDATE') {
  if (syncChannel) {
    try {
      syncChannel.postMessage({ type, timestamp: Date.now() });
    } catch { /* noop */ }
  }
}

export function subscribeToSync(callback) {
  if (!syncChannel) return () => {};
  const handler = (e) => callback(e.data);
  syncChannel.addEventListener('message', handler);
  return () => syncChannel.removeEventListener('message', handler);
}

export async function apiRequest(endpoint, options = {}, retries = 1) {
  const url = `${API_BASE_URL}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const cacheKey = `eftah_cache_${endpoint}`;

  try {
    const response = await fetch(url, { ...options, headers });
    const data = await response.json();

    if (response.status === 401 && !endpoint.startsWith('/api/auth/login') && !endpoint.startsWith('/api/auth/register')) {
      clearAuthSession();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('eftah:auth-expired', { detail: data.error || 'Session expired' }));
      }
    }

    if (!response.ok) {
      throw new Error(data.error || `Server error (${response.status})`);
    }

    if (method === 'GET') {
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ data, cachedAt: Date.now() }));
      } catch { /* noop */ }
    } else {
      notifySync('MUTATION');
    }

    return data;
  } catch (error) {
    const isNetworkError = error.message === 'Failed to fetch' || error.name === 'TypeError' || !navigator.onLine;

    if (isNetworkError && method === 'GET') {
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          return JSON.parse(cachedRaw).data;
        }
      } catch { /* noop */ }
    }

    if (isNetworkError && retries > 0) {
      await new Promise(r => setTimeout(r, 1200));
      return apiRequest(endpoint, options, retries - 1);
    }

    if (isNetworkError) {
      throw new Error('Unable to reach server. Please ensure the backend server is running and check your connection.');
    }

    throw error;
  }
}

export async function uploadMediaFiles(files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return apiRequest('/api/upload', {
    method: 'POST',
    body: formData
  });
}

export function getEventsUrl() {
  return `${API_BASE_URL}/api/events`;
}
