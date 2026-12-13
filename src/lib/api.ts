import type { ApiResponse } from '../shared/types.ts';

// Session token held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false && options.method && options.method !== 'GET') {
    throw new ApiError(
      'OFFLINE',
      'You are currently offline. Reconnect to save or submit changes.',
      0
    );
  }

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;

  if (!res.ok || !payload || !payload.ok) {
    const code = payload && !payload.ok ? payload.error.code : `HTTP_${res.status}`;
    const message =
      payload && !payload.ok
        ? payload.error.message
        : `Request failed (${res.status})`;
    throw new ApiError(code, message, res.status);
  }

  return payload.data;
}

export async function authSignInEmail(email: string, password: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/auth/sign-in/email', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });

  const bearerFromHeader = res.headers.get('set-auth-token');
  const data = (await res.json().catch(() => null)) as {
    token?: string;
    user?: unknown;
    message?: string;
  } | null;

  if (!res.ok) {
    throw new ApiError('AUTH_FAILED', data?.message || 'Invalid email or password.', res.status);
  }

  const token = bearerFromHeader || data?.token || null;
  if (token) setAuthToken(token);
  return data;
}

export async function authPreviewSignIn(email: string) {
  const res = await fetch('/api/dev/preview-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email }),
  });

  const bearerFromHeader = res.headers.get('set-auth-token');
  const data = (await res.json().catch(() => null)) as {
    token?: string;
    user?: unknown;
    error?: { message?: string };
    message?: string;
  } | null;

  if (!res.ok) {
    throw new ApiError('AUTH_FAILED', data?.error?.message || data?.message || 'Preview sign-in failed.', res.status);
  }

  const token = bearerFromHeader || data?.token || null;
  if (token) setAuthToken(token);
  return data;
}

export async function authSignUpEmail(payload: {
  name: string;
  email: string;
  password: string;
  institutionId: string;
  sectionId: string;
  studentCode?: string;
}) {
  const res = await fetch('/api/auth/sign-up/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const bearerFromHeader = res.headers.get('set-auth-token');
  const data = (await res.json().catch(() => null)) as {
    token?: string;
    message?: string;
  } | null;

  if (!res.ok) {
    throw new ApiError('SIGNUP_FAILED', data?.message || 'Could not create account.', res.status);
  }

  const token = bearerFromHeader || data?.token || null;
  if (token) setAuthToken(token);
  return data;
}

export async function authSignOut() {
  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  await fetch('/api/auth/sign-out', {
    method: 'POST',
    headers,
    credentials: 'include',
  }).catch(() => {});
  setAuthToken(null);
}

export async function uploadPrivateFile(
  file: File,
  options: { visibility: 'private_request' | 'section_resources' | 'announcement'; offeringId?: string }
): Promise<{ id: string; originalName: string; mimeType: string; sizeBytes: number }> {
  const form = new FormData();
  form.append('file', file);
  form.append('visibility', options.visibility);
  if (options.offeringId) form.append('offeringId', options.offeringId);

  return apiRequest('/api/files/upload', {
    method: 'POST',
    body: form,
  });
}

export async function downloadPrivateFile(fileId: string, fallbackName: string) {
  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, {
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiError('FILE_DOWNLOAD_FAILED', 'Unable to open file or permission denied.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
