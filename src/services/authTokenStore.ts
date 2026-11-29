// In-memory auth token store (never persists sensitive bearer tokens to localStorage/sessionStorage)

let currentBearerToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function setAuthToken(token: string | null) {
  currentBearerToken = token;
  tokenListeners.forEach((cb) => {
    try {
      cb(token);
    } catch {
      // ignore listener errors
    }
  });
}

export function getAuthToken(): string | null {
  return currentBearerToken;
}

export function onAuthTokenChange(cb: (token: string | null) => void): () => void {
  tokenListeners.add(cb);
  return () => {
    tokenListeners.delete(cb);
  };
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit & { tokenOverride?: string } = {}
): Promise<T> {
  const { tokenOverride, headers, ...rest } = options;
  const token = tokenOverride ?? currentBearerToken;

  const mergedHeaders = new Headers(headers || {});
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
  });

  const text = await response.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || `Erreur serveur (${response.status})`);
  }

  return data as T;
}
