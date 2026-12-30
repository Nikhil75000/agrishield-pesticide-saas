const TOKEN_KEY = 'agrishield_token';
const OFFLINE_QUEUE_KEY = 'agrishield_offline_bills';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const resp = await fetch(`/api${path}`, {
    ...options,
    headers,
    body: isFormData ? options.body : options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (resp.status === 401 && path !== '/auth/login') {
    setToken('');
    window.dispatchEvent(new Event('agrishield:logout'));
  }

  if (!resp.ok) {
    let msg = `Request failed (${resp.status})`;
    try {
      const err = await resp.json();
      if (err.error) msg = err.error;
    } catch {}
    throw new Error(msg);
  }
  return resp.json();
}

export function getOfflineBills() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function queueOfflineBill(bill) {
  const list = getOfflineBills();
  const queued = {
    ...bill,
    offlineId: `OFF-${Date.now()}`,
    queuedAt: new Date().toISOString(),
  };
  list.push(queued);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
  return queued;
}

export function clearOfflineBills() {
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
}

export function formatINR(num) {
  return `₹${Number(num || 0).toLocaleString('en-IN')}`;
}
