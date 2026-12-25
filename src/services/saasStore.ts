import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActivityLog,
  AiModel,
  AiProvider,
  AiUsageLog,
  ApiConfiguration,
  BuilderProject,
  CreditBalance,
  CreditTransaction,
  ProjectFileMap,
  PublishedSite,
  RoleDefinition,
  SubscriptionPlan,
  SystemSettings,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'ezzaheni@gmail.com';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function safeIdToken(user: User | null): Promise<string | null> {
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function ensureUserAccount(user: User): Promise<{
  profile: UserProfile;
  balance: CreditBalance;
}> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const balanceRef = doc(db, 'credit_balances', uid);
  const subRef = doc(db, 'subscriptions', uid);
  const isBootstrapAdmin =
    user.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL;

  try {
    const snap = await getDoc(userRef);
    let profile: UserProfile;

    if (!snap.exists()) {
      const assignedRole: UserRole = isBootstrapAdmin ? 'super_admin' : 'free';
      const payload = {
        uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Builder User').slice(0, 100),
        photoUrl: (user.photoURL || '').slice(0, 500),
        role: assignedRole,
        status: 'active' as UserStatus,
        planId: isBootstrapAdmin ? 'premium' : 'free',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      await setDoc(privateRef, {
        uid,
        email: (user.email || 'unknown@user.local').slice(0, 200),
        phone: (user.phoneNumber || '').slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      await setDoc(subRef, {
        userId: uid,
        planId: isBootstrapAdmin ? 'premium' : 'free',
        status: 'active',
        updatedAt: serverTimestamp(),
      });

      const welcomeCredits = isBootstrapAdmin ? 5000 : 100;
      await setDoc(balanceRef, {
        userId: uid,
        balance: welcomeCredits,
        totalGranted: welcomeCredits,
        totalSpent: 0,
        updatedAt: serverTimestamp(),
      });

      if (isBootstrapAdmin) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          role: 'super_admin',
          createdAt: serverTimestamp(),
        });
      }

      profile = {
        uid,
        displayName: payload.displayName,
        photoUrl: payload.photoUrl,
        email: user.email || undefined,
        role: assignedRole,
        status: 'active',
        planId: payload.planId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    } else {
      const data = snap.data();
      let currentRole = data.role as UserRole;
      if (isBootstrapAdmin && currentRole !== 'super_admin') {
        await updateDoc(userRef, {
          role: 'super_admin',
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'admins', uid), {
          uid,
          role: 'super_admin',
          createdAt: serverTimestamp(),
        });
        currentRole = 'super_admin';
      } else if (isBootstrapAdmin) {
        const adminDocRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminDocRef);
        if (!adminSnap.exists()) {
          await setDoc(adminDocRef, {
            uid,
            role: 'super_admin',
            createdAt: serverTimestamp(),
          });
        }
      }
      let email: string | undefined = user.email || undefined;
      try {
        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          email = privSnap.data().email || email;
        }
      } catch {
        // Keep auth email fallback
      }
      profile = {
        uid,
        displayName: data.displayName || 'Builder User',
        photoUrl: data.photoUrl || undefined,
        email,
        role: currentRole,
        status: data.status as UserStatus,
        planId: data.planId || 'free',
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    }

    const balSnap = await getDoc(balanceRef);
    const balance: CreditBalance = balSnap.exists()
      ? {
          userId: uid,
          balance: Number(balSnap.data().balance ?? 0),
          totalGranted: Number(balSnap.data().totalGranted ?? 0),
          totalSpent: Number(balSnap.data().totalSpent ?? 0),
          updatedAt: toMillis(balSnap.data().updatedAt),
        }
      : { userId: uid, balance: 0, totalGranted: 0, totalSpent: 0, updatedAt: Date.now() };

    return { profile, balance };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function bootstrapPlatformDefaultsIfNeeded(actor: UserProfile): Promise<void> {
  if (actor.role !== 'super_admin') return;
  const settingsRef = doc(db, 'system_settings', 'global');
  try {
    const settingsSnap = await getDoc(settingsRef);
    if (settingsSnap.exists()) return;

    await setDoc(settingsRef, {
      platformName: 'Builder Cloud',
      allowRegistration: true,
      maintenanceMode: false,
      defaultPlanId: 'free',
      welcomeCredits: 100,
      rateLimitPerMinute: 20,
      updatedAt: serverTimestamp(),
    });

    const roles: Array<Omit<RoleDefinition, 'updatedAt'>> = [
      {
        id: 'super_admin',
        name: 'Super Admin',
        description: 'Full platform control over users, models, APIs, plans, credits, and settings.',
        permissions: ['*'],
      },
      {
        id: 'admin',
        name: 'Admin',
        description: 'Manage users, credits, project monitoring, and usage analytics.',
        permissions: ['users.read', 'users.write', 'credits.adjust', 'analytics.read', 'projects.read'],
      },
      {
        id: 'premium',
        name: 'Premium User',
        description: 'Full access to all enabled AI models and highest project limits.',
        permissions: ['builder.use', 'models.premium', 'projects.manage', 'export.zip'],
      },
      {
        id: 'pro',
        name: 'Pro User',
        description: 'Expanded credits and access to Pro-tier AI models.',
        permissions: ['builder.use', 'models.pro', 'projects.manage', 'export.zip'],
      },
      {
        id: 'free',
        name: 'Free User',
        description: 'Starter credits and access to Free-tier models.',
        permissions: ['builder.use', 'models.free', 'projects.manage'],
      },
    ];
    for (const r of roles) {
      await setDoc(doc(db, 'roles', r.id), { ...r, updatedAt: serverTimestamp() });
    }

    const plans: Array<Omit<SubscriptionPlan, 'updatedAt'>> = [
      {
        id: 'free',
        name: 'Gratis',
        description: 'Paket awal untuk mencoba pembuatan aplikasi web berbasis AI.',
        priceMonthlyUsd: 0,
        monthlyCredits: 100,
        maxProjects: 3,
        minRole: 'free',
        active: true,
      },
      {
        id: 'pro',
        name: 'Pro',
        description: 'Untuk kreator yang rutin membangun dan mempublikasikan situs maupun aplikasi.',
        priceMonthlyUsd: 299000,
        monthlyCredits: 1500,
        maxProjects: 25,
        minRole: 'pro',
        active: true,
      },
      {
        id: 'premium',
        name: 'Premium',
        description: 'Kapasitas multi-model bervolume tinggi untuk agensi dan tim SaaS.',
        priceMonthlyUsd: 799000,
        monthlyCredits: 5000,
        maxProjects: 100,
        minRole: 'premium',
        active: true,
      },
    ];
    for (const p of plans) {
      await setDoc(doc(db, 'plans', p.id), { ...p, updatedAt: serverTimestamp() });
    }

    await setDoc(doc(db, 'ai_providers', 'bankai'), {
      id: 'bankai',
      name: 'BankAI Gateway',
      baseUrl: 'https://bankai.web.id/api',
      enabled: true,
      isPrimary: true,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'ai_providers', 'gemini'), {
      id: 'gemini',
      name: 'Google Gemini',
      baseUrl: 'https://generativelanguage.googleapis.com',
      enabled: true,
      isPrimary: false,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'api_configurations', 'bankai'), {
      id: 'bankai',
      providerId: 'bankai',
      baseUrl: 'https://bankai.web.id/api',
      defaultModelId: 'auto',
      streamingEnabled: true,
      retryAttempts: 2,
      timeoutMs: 90000,
      lastTestStatus: 'untested',
      lastTestMessage: 'Configure BANKAI_API_KEY in Settings > Secrets, then run connection test.',
      lastTestLatencyMs: 0,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'ai_models', 'bankai_auto'), {
      id: 'bankai_auto',
      modelId: 'auto',
      providerId: 'bankai',
      displayName: 'BankAI Auto Router',
      description: 'Routes prompts automatically through BankAI (bankai.web.id).',
      enabled: true,
      isDefault: false,
      creditCostPerRequest: 2,
      creditPer1kTokens: 1,
      minTier: 'free',
      maxTokens: 16384,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'ai_models', 'gemini_helium'), {
      id: 'gemini_helium',
      modelId: 'gemini-helium',
      providerId: 'gemini',
      displayName: 'Gemini Helium',
      description: 'Fast built-in server-side code generation model.',
      enabled: true,
      isDefault: true,
      creditCostPerRequest: 2,
      creditPer1kTokens: 0.5,
      minTier: 'free',
      maxTokens: 32768,
      updatedAt: serverTimestamp(),
    });

    await logAdminActivity(
      actor,
      'platform.bootstrap',
      'system_settings',
      'global',
      'Initialized default roles, plans, BankAI & Gemini providers, and starter models.'
    );
  } catch (err) {
    console.warn('Bootstrap skipped or failed:', err);
  }
}

export async function logAdminActivity(
  actor: Pick<UserProfile, 'uid' | 'email'>,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): Promise<void> {
  const id = makeDocId('act');
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      actorId: actor.uid,
      actorEmail: (actor.email || '').slice(0, 200),
      action: action.slice(0, 100),
      targetType: targetType.slice(0, 64),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

// --- Read Helpers ---
export async function fetchAiCatalog(): Promise<{
  providers: AiProvider[];
  models: AiModel[];
  plans: SubscriptionPlan[];
  roles: RoleDefinition[];
  settings: SystemSettings | null;
}> {
  const [provSnap, modSnap, planSnap, roleSnap, setSnap] = await Promise.all([
    getDocs(query(collection(db, 'ai_providers'), limit(20))),
    getDocs(query(collection(db, 'ai_models'), limit(100))),
    getDocs(query(collection(db, 'plans'), limit(20))),
    getDocs(query(collection(db, 'roles'), limit(20))),
    getDoc(doc(db, 'system_settings', 'global')),
  ]);

  return {
    providers: provSnap.docs.map((d) => ({ ...(d.data() as AiProvider), updatedAt: toMillis(d.data().updatedAt) })),
    models: modSnap.docs.map((d) => ({ ...(d.data() as AiModel), updatedAt: toMillis(d.data().updatedAt) })),
    plans: planSnap.docs.map((d) => ({ ...(d.data() as SubscriptionPlan), updatedAt: toMillis(d.data().updatedAt) })),
    roles: roleSnap.docs.map((d) => ({ ...(d.data() as RoleDefinition), updatedAt: toMillis(d.data().updatedAt) })),
    settings: setSnap.exists()
      ? { ...(setSnap.data() as SystemSettings), updatedAt: toMillis(setSnap.data().updatedAt) }
      : null,
  };
}

export async function fetchApiConfigurations(): Promise<ApiConfiguration[]> {
  try {
    const snap = await getDocs(query(collection(db, 'api_configurations'), limit(20)));
    return snap.docs.map((d) => ({
      ...(d.data() as ApiConfiguration),
      updatedAt: toMillis(d.data().updatedAt),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'api_configurations');
  }
}

export async function fetchAdminUsers(): Promise<Array<UserProfile & { balance: number }>> {
  try {
    const [usersSnap, balSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'credit_balances'), limit(100))),
    ]);
    const balMap = new Map<string, number>();
    balSnap.docs.forEach((d) => balMap.set(d.id, Number(d.data().balance ?? 0)));

    const list = await Promise.all(
      usersSnap.docs.map(async (d) => {
        const data = d.data();
        let email: string | undefined;
        try {
          const priv = await getDoc(doc(db, 'users', d.id, 'private', 'info'));
          if (priv.exists()) email = priv.data().email;
        } catch {
          // Skip if unreadable
        }
        return {
          uid: d.id,
          displayName: data.displayName || 'User',
          photoUrl: data.photoUrl || undefined,
          email,
          role: data.role as UserRole,
          status: data.status as UserStatus,
          planId: data.planId || 'free',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
          balance: balMap.get(d.id) ?? 0,
        };
      })
    );
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchUsageLogs(scopeUserId?: string): Promise<AiUsageLog[]> {
  try {
    const q = scopeUserId
      ? query(collection(db, 'ai_usage_logs'), where('userId', '==', scopeUserId), limit(150))
      : query(collection(db, 'ai_usage_logs'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AiUsageLog, 'id'>),
        createdAt: toMillis(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ai_usage_logs');
  }
}

export async function fetchCreditTransactions(scopeUserId?: string): Promise<CreditTransaction[]> {
  try {
    const q = scopeUserId
      ? query(collection(db, 'credit_transactions'), where('userId', '==', scopeUserId), limit(100))
      : query(collection(db, 'credit_transactions'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CreditTransaction, 'id'>),
        createdAt: toMillis(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'credit_transactions');
  }
}

export async function fetchActivityLogs(): Promise<ActivityLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activity_logs'), limit(150)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityLog, 'id'>),
        createdAt: toMillis(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activity_logs');
  }
}

export async function fetchProjectsFromDb(ownerId?: string): Promise<Array<{
  id: string;
  ownerId: string;
  name: string;
  description: string;
  status: string;
  fileCount: number;
  versionCount: number;
  lastModelId?: string;
  publishedSlug?: string;
  updatedAt: number;
  createdAt: number;
}>> {
  try {
    const q = ownerId
      ? query(collection(db, 'projects'), where('ownerId', '==', ownerId), limit(100))
      : query(collection(db, 'projects'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ownerId: d.data().ownerId,
        name: d.data().name,
        description: d.data().description || '',
        status: d.data().status || 'active',
        fileCount: Number(d.data().fileCount ?? 0),
        versionCount: Number(d.data().versionCount ?? 0),
        lastModelId: d.data().lastModelId || undefined,
        publishedSlug: d.data().publishedSlug || undefined,
        createdAt: toMillis(d.data().createdAt),
        updatedAt: toMillis(d.data().updatedAt),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'projects');
  }
}

export async function fetchProjectFiles(projectId: string): Promise<ProjectFileMap> {
  const snap = await getDocs(query(collection(db, 'projects', projectId, 'files'), limit(50)));
  const map: ProjectFileMap = {};
  snap.docs.forEach((d) => {
    const data = d.data();
    if (typeof data.path === 'string' && typeof data.content === 'string') {
      map[data.path] = data.content;
    }
  });
  return map;
}

export async function syncProjectToFirestore(ownerId: string, project: BuilderProject): Promise<void> {
  const projRef = doc(db, 'projects', project.id);
  const files = Object.entries(project.files);
  try {
    const existingSnap = await getDoc(projRef);
    if (!existingSnap.exists()) {
      await setDoc(projRef, {
        ownerId,
        name: project.name.slice(0, 120) || 'Untitled App',
        description: project.description.slice(0, 500) || '',
        status: 'active',
        fileCount: files.length,
        versionCount: Math.max(1, project.versions.length),
        activeVersionId: (project.activeVersionId || '').slice(0, 128),
        lastModelId: (project.lastModelId || '').slice(0, 128),
        ...(project.publishedSlug ? { publishedSlug: project.publishedSlug.slice(0, 64) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(projRef, {
        name: project.name.slice(0, 120) || 'Untitled App',
        description: project.description.slice(0, 500) || '',
        status: 'active',
        fileCount: files.length,
        versionCount: Math.max(1, project.versions.length),
        activeVersionId: (project.activeVersionId || '').slice(0, 128),
        lastModelId: (project.lastModelId || '').slice(0, 128),
        ...(project.publishedSlug ? { publishedSlug: project.publishedSlug.slice(0, 64) } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    for (const [filePath, content] of files) {
      if (content.length > 195_000) continue;
      const safeFileDocId = filePath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      await setDoc(doc(db, 'projects', project.id, 'files', safeFileDocId), {
        ownerId,
        path: filePath.slice(0, 180),
        content,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Project cloud sync skipped:', err);
  }
}

// --- Published Live Sites ---
export function slugifyProjectName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (cleaned.length >= 3) return cleaned;
  return `${cleaned || 'app'}-${Math.random().toString(36).slice(2, 6)}`;
}

export function isValidPublishSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= 64 && /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug);
}

export async function fetchPublishedSite(slug: string): Promise<PublishedSite | null> {
  const clean = slug.trim().toLowerCase();
  if (!isValidPublishSlug(clean)) return null;
  try {
    const snap = await getDoc(doc(db, 'published_sites', clean));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      slug: data.slug,
      projectId: data.projectId,
      ownerId: data.ownerId,
      title: data.title || 'Published App',
      html: data.html || '',
      versionNumber: Number(data.versionNumber ?? 1),
      publishedAt: toMillis(data.publishedAt),
      updatedAt: toMillis(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `published_sites/${clean}`);
  }
}

export async function publishProjectSite(params: {
  ownerId: string;
  project: BuilderProject;
  slug: string;
  html: string;
  previousSlug?: string;
}): Promise<PublishedSite> {
  const cleanSlug = params.slug.trim().toLowerCase();
  if (!isValidPublishSlug(cleanSlug)) {
    throw new Error('Slug harus 3–64 karakter (huruf kecil, angka, dan tanda hubung).');
  }
  if (!params.html.trim()) {
    throw new Error('Tidak ada HTML yang dapat dipublikasikan.');
  }
  if (params.html.length > 395_000) {
    throw new Error('Ukuran hasil build melebihi batas publikasi (395 KB).');
  }

  const siteRef = doc(db, 'published_sites', cleanSlug);
  const existing = await getDoc(siteRef);

  if (existing.exists() && existing.data().ownerId !== params.ownerId) {
    throw new Error(`URL "/sites/${cleanSlug}" sudah dipakai pengguna lain. Silakan pilih slug lain.`);
  }

  const title = (params.project.name || 'Published App').trim().slice(0, 120);
  const versionNumber = Math.max(1, params.project.versions.length);

  try {
    // Ensure project record exists in Firestore before updating publishedSlug
    await syncProjectToFirestore(params.ownerId, {
      ...params.project,
      publishedSlug: cleanSlug,
    });

    if (existing.exists()) {
      await updateDoc(siteRef, {
        title,
        html: params.html,
        projectId: params.project.id,
        versionNumber,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(siteRef, {
        slug: cleanSlug,
        projectId: params.project.id,
        ownerId: params.ownerId,
        title,
        html: params.html,
        versionNumber,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // If user renamed their slug, remove the old published record if they own it
    if (params.previousSlug && params.previousSlug !== cleanSlug && isValidPublishSlug(params.previousSlug)) {
      try {
        const oldRef = doc(db, 'published_sites', params.previousSlug);
        const oldSnap = await getDoc(oldRef);
        if (oldSnap.exists() && oldSnap.data().ownerId === params.ownerId) {
          await deleteDoc(oldRef);
        }
      } catch {
        // Non-blocking cleanup
      }
    }

    return {
      slug: cleanSlug,
      projectId: params.project.id,
      ownerId: params.ownerId,
      title,
      html: params.html,
      versionNumber,
      publishedAt: existing.exists() ? toMillis(existing.data().publishedAt) : Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `published_sites/${cleanSlug}`);
  }
}

export async function unpublishProjectSite(projectId: string, slug: string): Promise<void> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!isValidPublishSlug(cleanSlug)) return;
  try {
    await deleteDoc(doc(db, 'published_sites', cleanSlug));
    const projRef = doc(db, 'projects', projectId);
    const projSnap = await getDoc(projRef);
    if (projSnap.exists()) {
      await updateDoc(projRef, {
        publishedSlug: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `published_sites/${cleanSlug}`);
  }
}

// --- Atomic Credit Deduction & Usage Logging ---
export async function recordAiUsageAndDeductCredits(params: {
  userId: string;
  projectId: string;
  providerId: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  creditsCharged: number;
  latencyMs: number;
  status: 'success' | 'error';
  errorMessage?: string;
  requestId: string;
}): Promise<CreditBalance> {
  const charge = params.status === 'success' ? Math.max(0, Math.round(params.creditsCharged * 100) / 100) : 0;
  const balRef = doc(db, 'credit_balances', params.userId);
  const txRef = doc(db, 'credit_transactions', makeDocId('tx'));
  const logRef = doc(db, 'ai_usage_logs', makeDocId('log'));

  try {
    const updatedBalance = await runTransaction(db, async (tx) => {
      const balSnap = await tx.get(balRef);
      const curBalance = balSnap.exists() ? Number(balSnap.data().balance ?? 0) : 0;
      const curGranted = balSnap.exists() ? Number(balSnap.data().totalGranted ?? 0) : 0;
      const curSpent = balSnap.exists() ? Number(balSnap.data().totalSpent ?? 0) : 0;

      const nextBalance = Math.max(0, Math.round((curBalance - charge) * 100) / 100);
      const nextSpent = Math.round((curSpent + (curBalance - nextBalance)) * 100) / 100;

      if (charge > 0 && balSnap.exists()) {
        tx.update(balRef, {
          balance: nextBalance,
          totalSpent: nextSpent,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: params.userId,
          type: 'usage',
          amount: -charge,
          balanceAfter: nextBalance,
          requestId: params.requestId.slice(0, 128),
          modelId: params.modelId.slice(0, 128),
          note: `AI generation (${params.modelId} · ${params.totalTokens} tokens)`.slice(0, 300),
          actorId: params.userId,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(logRef, {
        userId: params.userId,
        projectId: params.projectId.slice(0, 128),
        providerId: params.providerId.slice(0, 64),
        modelId: params.modelId.slice(0, 128),
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens: params.totalTokens,
        creditsCharged: charge,
        latencyMs: params.latencyMs,
        status: params.status,
        errorMessage: (params.errorMessage || '').slice(0, 300),
        createdAt: serverTimestamp(),
      });

      return {
        userId: params.userId,
        balance: nextBalance,
        totalGranted: curGranted,
        totalSpent: nextSpent,
        updatedAt: Date.now(),
      };
    });
    return updatedBalance;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'credit_balances');
  }
}

// --- Admin Mutations ---
export async function adminAdjustUserCredits(
  actor: UserProfile,
  targetUserId: string,
  delta: number,
  note: string
): Promise<number> {
  const balRef = doc(db, 'credit_balances', targetUserId);
  const txRef = doc(db, 'credit_transactions', makeDocId('tx'));
  const cleanDelta = Math.round(delta * 100) / 100;
  if (cleanDelta === 0) return 0;

  try {
    const newBal = await runTransaction(db, async (tx) => {
      const snap = await tx.get(balRef);
      const curBal = snap.exists() ? Number(snap.data().balance ?? 0) : 0;
      const curGranted = snap.exists() ? Number(snap.data().totalGranted ?? 0) : 0;
      const curSpent = snap.exists() ? Number(snap.data().totalSpent ?? 0) : 0;

      const nextBal = Math.max(0, Math.round((curBal + cleanDelta) * 100) / 100);
      const nextGranted = cleanDelta > 0 ? Math.round((curGranted + cleanDelta) * 100) / 100 : curGranted;
      const nextSpent = cleanDelta < 0 ? Math.round((curSpent + Math.abs(cleanDelta)) * 100) / 100 : curSpent;

      tx.set(balRef, {
        userId: targetUserId,
        balance: nextBal,
        totalGranted: nextGranted,
        totalSpent: nextSpent,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: targetUserId,
        type: cleanDelta > 0 ? 'grant' : 'deduct',
        amount: cleanDelta,
        balanceAfter: nextBal,
        note: (note || (cleanDelta > 0 ? 'Manual credit grant by admin' : 'Manual credit deduction by admin')).slice(0, 300),
        actorId: actor.uid,
        createdAt: serverTimestamp(),
      });

      return nextBal;
    });

    await logAdminActivity(
      actor,
      cleanDelta > 0 ? 'credits.grant' : 'credits.deduct',
      'credit_balances',
      targetUserId,
      `${cleanDelta > 0 ? '+' : ''}${cleanDelta} credits (${note || 'Admin adjustment'})`
    );
    return newBal;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `credit_balances/${targetUserId}`);
  }
}

export async function adminUpdateUser(
  actor: UserProfile,
  targetUserId: string,
  updates: { role?: UserRole; status?: UserStatus; planId?: string }
): Promise<void> {
  const ref = doc(db, 'users', targetUserId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('User not found.');
    const cur = snap.data();
    const nextRole = updates.role ?? cur.role;
    const nextStatus = updates.status ?? cur.status;
    const nextPlanId = updates.planId ?? cur.planId;

    await updateDoc(ref, {
      role: nextRole,
      status: nextStatus,
      planId: nextPlanId,
      updatedAt: serverTimestamp(),
    });

    if (updates.role) {
      if (updates.role === 'admin' || updates.role === 'super_admin') {
        await setDoc(doc(db, 'admins', targetUserId), {
          uid: targetUserId,
          role: updates.role,
          createdAt: serverTimestamp(),
        });
      } else {
        try {
          await deleteDoc(doc(db, 'admins', targetUserId));
        } catch {
          // Ignore missing admin doc
        }
      }
    }

    if (updates.planId) {
      await setDoc(doc(db, 'subscriptions', targetUserId), {
        userId: targetUserId,
        planId: nextPlanId,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    }

    await logAdminActivity(
      actor,
      'user.update',
      'users',
      targetUserId,
      `role=${nextRole}, status=${nextStatus}, plan=${nextPlanId}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

export async function adminSaveAiModel(
  actor: UserProfile,
  model: Omit<AiModel, 'updatedAt'>
): Promise<void> {
  const id = model.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    if (model.isDefault) {
      const existingModels = await getDocs(query(collection(db, 'ai_models'), limit(100)));
      for (const m of existingModels.docs) {
        if (m.id !== id && m.data().isDefault) {
          await updateDoc(doc(db, 'ai_models', m.id), {
            isDefault: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await setDoc(doc(db, 'ai_models', id), {
      ...model,
      id,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'model.save',
      'ai_models',
      id,
      `Saved ${model.displayName} (${model.providerId}/${model.modelId}), enabled=${model.enabled}, default=${model.isDefault}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ai_models/${id}`);
  }
}

export async function adminDeleteAiModel(actor: UserProfile, modelDocId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ai_models', modelDocId));
    await logAdminActivity(actor, 'model.delete', 'ai_models', modelDocId, `Removed model ${modelDocId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ai_models/${modelDocId}`);
  }
}

export async function adminSaveApiConfig(
  actor: UserProfile,
  config: Omit<ApiConfiguration, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'api_configurations', config.id), {
      ...config,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'api_config.update',
      'api_configurations',
      config.id,
      `Updated ${config.providerId} baseUrl=${config.baseUrl}, defaultModel=${config.defaultModelId}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `api_configurations/${config.id}`);
  }
}

export async function adminSavePlan(
  actor: UserProfile,
  plan: Omit<SubscriptionPlan, 'updatedAt'>
): Promise<void> {
  const id = plan.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  try {
    await setDoc(doc(db, 'plans', id), {
      ...plan,
      id,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'plan.save',
      'plans',
      id,
      `Menyimpan paket ${plan.name} (Rp ${plan.priceMonthlyUsd.toLocaleString('id-ID')}/bln, ${plan.monthlyCredits} kredit)`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `plans/${id}`);
  }
}

export async function adminSaveSystemSettings(
  actor: UserProfile,
  settings: Omit<SystemSettings, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'system_settings', 'global'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'settings.update',
      'system_settings',
      'global',
      `Updated settings (name=${settings.platformName}, welcomeCredits=${settings.welcomeCredits}, rateLimit=${settings.rateLimitPerMinute})`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_settings/global');
  }
}

export async function updateOwnDisplayName(uid: string, displayName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, 100) || 'Builder User',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}
