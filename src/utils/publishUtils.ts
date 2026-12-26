export const MAX_PUBLISH_BYTES = 395_000;

export function getUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return unescape(encodeURIComponent(text)).length;
}

export function formatFirestoreActionError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message || '';
  let parsedError = raw;
  let emailVerified: boolean | null | undefined;
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      authInfo?: { emailVerified?: boolean | null };
    };
    if (parsed && typeof parsed.error === 'string') {
      parsedError = parsed.error;
      emailVerified = parsed.authInfo?.emailVerified;
    }
  } catch {
    // Plain Error message
  }

  const lower = parsedError.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient permissions')) {
    if (emailVerified === false) {
      return 'Akun email Anda belum terverifikasi. Gunakan akun Google terverifikasi untuk mempublikasikan situs.';
    }
    return 'Izin akses Firestore ditolak. Pastikan Anda sudah masuk dengan akun pemilik proyek dan coba lagi.';
  }
  if (
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch') ||
    lower.includes('network')
  ) {
    return 'Koneksi ke server publikasi sedang offline atau terganggu. Periksa internet Anda lalu coba lagi.';
  }
  if (lower.includes('already-exists') || lower.includes('sudah dipakai')) {
    return parsedError;
  }
  if (lower.includes('exceeds') || lower.includes('too large') || lower.includes('resource-exhausted')) {
    return 'Ukuran hasil build melebihi batas penyimpanan publikasi (395 KB).';
  }
  return parsedError || fallback;
}

export function slugifyProjectName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  if (cleaned.length >= 3) return cleaned;
  if (cleaned.length > 0) return `${cleaned}-app`;
  return 'aplikasi-saya';
}

export function isValidPublishSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= 64 && /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug);
}

export function normalizeCustomDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

export function isValidCustomDomain(domain: string): boolean {
  const clean = normalizeCustomDomain(domain);
  if (clean.length < 4 || clean.length > 120) return false;
  if (clean === 'localhost' || clean.endsWith('.local') || /^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return false;
  }
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(clean);
}
