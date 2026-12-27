export const MAX_PUBLISH_BYTES = 395_000;

export function getUtf8ByteLength(input: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).length;
  }
  return input.length;
}

export function slugifyProjectName(name: string): string {
  const cleaned = (name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  if (!cleaned) return 'aplikasi-saya';
  if (cleaned.length < 3) {
    return `${cleaned}-app`.slice(0, 48);
  }
  return cleaned;
}

export function isValidPublishSlug(slug: string): boolean {
  if (!slug || typeof slug !== 'string') return false;
  const normalized = slug.trim();
  if (normalized.length < 3 || normalized.length > 64) return false;
  return /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(normalized);
}

export function normalizeCustomDomain(domain: string): string {
  return (domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

export function isValidCustomDomain(domain: string): boolean {
  const clean = normalizeCustomDomain(domain);
  if (!clean || clean.length < 4 || clean.length > 120) return false;
  if (
    clean === 'localhost' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean.endsWith('.localhost') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(clean)
  ) {
    return false;
  }
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(clean);
}

export function formatFirestoreActionError(err: unknown, fallback = 'Operasi gagal.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);
  let extractedMsg = raw;
  let emailVerified: boolean | undefined;

  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      authInfo?: { emailVerified?: boolean };
    };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        extractedMsg = parsed.error.trim();
      }
      if (typeof parsed.authInfo?.emailVerified === 'boolean') {
        emailVerified = parsed.authInfo.emailVerified;
      }
    }
  } catch {
    // Plain error message
  }

  const lower = extractedMsg.toLowerCase();
  if (lower.includes('offline') || lower.includes('network')) {
    return 'Koneksi Anda sedang offline. Periksa jaringan internet lalu coba lagi.';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    if (emailVerified === false) {
      return 'Izin ditolak karena email akun Anda belum terverifikasi. Verifikasi email terlebih dahulu lalu coba lagi.';
    }
    return 'Izin akses Firestore ditolak. Pastikan Anda sudah masuk dengan akun yang terverifikasi.';
  }
  return extractedMsg || fallback;
}
