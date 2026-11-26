let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setApiAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getApiAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'QuadraSPA',
        },
      });
      if (!res.ok) {
        inMemoryAccessToken = null;
        return null;
      }
      const data = await res.json();
      inMemoryAccessToken = data.accessToken || null;
      return inMemoryAccessToken;
    } catch {
      inMemoryAccessToken = null;
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers, body, ...rest } = options;
  const reqHeaders = new Headers(headers || {});
  reqHeaders.set('X-Requested-With', 'QuadraSPA');

  if (!(body instanceof FormData) && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    reqHeaders.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  let response = await fetch(url, {
    ...rest,
    body,
    headers: reqHeaders,
    credentials: 'include',
  });

  if (response.status === 401 && !skipAuthRefresh && !url.includes('/api/auth/login')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      reqHeaders.set('Authorization', `Bearer ${newToken}`);
      response = await fetch(url, {
        ...rest,
        body,
        headers: reqHeaders,
        credentials: 'include',
      });
    }
  }

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    let details: unknown;
    try {
      const json = await response.json();
      errMsg = json.error || errMsg;
      details = json.details;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(errMsg, response.status, details);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json() as Promise<T>;
  }
  return response.text() as unknown as T;
}

export async function apiDownload(url: string, filename: string): Promise<void> {
  const reqHeaders = new Headers({ 'X-Requested-With': 'QuadraSPA' });
  if (inMemoryAccessToken) {
    reqHeaders.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  let response = await fetch(url, { headers: reqHeaders, credentials: 'include' });
  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      reqHeaders.set('Authorization', `Bearer ${newToken}`);
      response = await fetch(url, { headers: reqHeaders, credentials: 'include' });
    }
  }
  if (!response.ok) {
    throw new ApiError('Export download failed', response.status);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
