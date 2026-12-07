const REF_STORAGE_KEY = 'belajaryuk_ref_code';
const REF_EXPIRY_KEY = 'belajaryuk_ref_expires';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function captureReferralFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref && ref.trim().length >= 3) {
      const clean = ref.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      localStorage.setItem(REF_STORAGE_KEY, clean);
      localStorage.setItem(REF_EXPIRY_KEY, String(Date.now() + THIRTY_DAYS_MS));
      fetch('/api/affiliate/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      }).catch(() => {});
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function getSavedReferralCode(): string {
  try {
    const code = localStorage.getItem(REF_STORAGE_KEY);
    const exp = Number(localStorage.getItem(REF_EXPIRY_KEY) || 0);
    if (!code || (exp && Date.now() > exp)) {
      localStorage.removeItem(REF_STORAGE_KEY);
      localStorage.removeItem(REF_EXPIRY_KEY);
      return '';
    }
    return code;
  } catch {
    return '';
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string; message?: string }).error || (data as { message?: string }).message || `Permintaan gagal (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}
