/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const TOKEN_STORAGE_KEY = "pbi_auth_token";
const USER_STORAGE_KEY = "pbi_auth_user";
const REMEMBER_STORAGE_KEY = "pbi_remember_me";

export interface AuthUser {
  email: string;
  name: string;
  role: string;
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized() {
  clearAuthSession();
  unauthorizedListeners.forEach((fn) => fn());
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY) || sessionStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function isRememberedLocally(): boolean {
  try {
    return localStorage.getItem(REMEMBER_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setAuthSession(token: string, user: AuthUser, remember = true) {
  try {
    clearAuthSession();
    const target = remember ? localStorage : sessionStorage;
    target.setItem(TOKEN_STORAGE_KEY, token);
    target.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    localStorage.setItem(REMEMBER_STORAGE_KEY, remember ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Authenticated fetch wrapper that attaches the bearer session token
 * and automatically clears the session if the backend returns HTTP 401.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(input, {
    ...init,
    headers,
    credentials: init.credentials || "same-origin",
  });

  if (res.status === 401) {
    notifyUnauthorized();
  }

  return res;
}
