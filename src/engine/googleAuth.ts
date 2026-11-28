import type { UserProfile } from './types';

export const GOOGLE_ROLES_STORAGE_KEY = 'autoanalyst-google-roles';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const VALID_ROLES = new Set<UserProfile['role']>(['Student', 'Data Analyst', 'Business']);

export interface GoogleIdentityProfile {
  sub?: string;
  name: string;
  email: string;
  photo?: string;
}

export interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
    }
  ) => void;
  disableAutoSelect?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi;
      };
    };
  }
}

/**
 * Returns the configured Google Identity Services client ID from VITE_GOOGLE_CLIENT_ID,
 * or null when not configured.
 */
export function getGoogleClientId(): string | null {
  try {
    const raw = (import.meta as { env?: Record<string, unknown> }).env?.VITE_GOOGLE_CLIENT_ID;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * Ensures any profile photo URL uses https: so javascript:/data: schemes can never enter an <img>.
 */
export function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Decodes a base64url-encoded JWT segment into a UTF-8 string safely in both browser and Node.
 */
export function decodeBase64UrlToUtf8(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  // Node.js fallback for unit testing
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Client-side decoder for Google Identity Services ID tokens (JWT).
 * Extracts name, email, and validated https profile photo. Returns null on invalid or expired tokens.
 */
export function parseGoogleIdToken(
  credential: string,
  options?: { expectedClientId?: string; nowSeconds?: number }
): GoogleIdentityProfile | null {
  if (typeof credential !== 'string') return null;
  const parts = credential.split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const jsonText = decodeBase64UrlToUtf8(parts[1]);
    const payload = JSON.parse(jsonText) as Record<string, unknown>;
    if (!payload || typeof payload !== 'object') return null;

    if (options?.expectedClientId && payload.aud !== options.expectedClientId) {
      return null;
    }

    if (typeof payload.exp === 'number') {
      const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
      if (payload.exp <= nowSeconds) {
        return null;
      }
    }

    const email = typeof payload.email === 'string' ? payload.email.trim() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return null;
    }

    const rawName =
      typeof payload.name === 'string' && payload.name.trim().length > 0
        ? payload.name.trim()
        : typeof payload.given_name === 'string' && payload.given_name.trim().length > 0
          ? payload.given_name.trim()
          : email.split('@')[0];

    const photo = isSafeHttpsUrl(payload.picture) ? payload.picture.trim() : undefined;
    const sub = typeof payload.sub === 'string' && payload.sub.trim() ? payload.sub.trim() : undefined;

    return {
      sub,
      name: rawName,
      email,
      photo,
    };
  } catch {
    return null;
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getBrowserStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readGoogleRoleMap(storage: StorageLike | null): Record<string, UserProfile['role']> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(GOOGLE_ROLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, UserProfile['role']> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'string' && VALID_ROLES.has(val as UserProfile['role'])) {
        clean[key.toLowerCase()] = val as UserProfile['role'];
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getSavedGoogleRole(
  email: string,
  storage?: StorageLike
): UserProfile['role'] | null {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  const map = readGoogleRoleMap(getBrowserStorage(storage));
  return map[key] ?? null;
}

export function saveGoogleRole(
  email: string,
  role: UserProfile['role'],
  storage?: StorageLike
): void {
  const key = email.trim().toLowerCase();
  if (!key || !VALID_ROLES.has(role)) return;
  const store = getBrowserStorage(storage);
  if (!store) return;
  try {
    const map = readGoogleRoleMap(store);
    map[key] = role;
    store.setItem(GOOGLE_ROLES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota failures
  }
}

let gisLoadPromise: Promise<GoogleAccountsIdApi> | null = null;

/**
 * Loads the official Google Identity Services script on demand (only when VITE_GOOGLE_CLIENT_ID is set).
 */
export function loadGoogleIdentityScript(): Promise<GoogleAccountsIdApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }

  const existingApi = window.google?.accounts?.id;
  if (existingApi) {
    return Promise.resolve(existingApi);
  }

  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<GoogleAccountsIdApi>((resolve, reject) => {
    const onReady = () => {
      const api = window.google?.accounts?.id;
      if (api) {
        resolve(api);
      } else {
        gisLoadPromise = null;
        reject(new Error('Google Identity Services loaded without accounts.id API.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    if (existingScript) {
      if (window.google?.accounts?.id) {
        onReady();
        return;
      }
      existingScript.addEventListener('load', onReady, { once: true });
      existingScript.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Could not load Google sign-in script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = onReady;
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google sign-in script.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function disableGoogleAutoSelect(): void {
  if (typeof window === 'undefined') return;
  try {
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    // Ignore if GIS is not loaded
  }
}
