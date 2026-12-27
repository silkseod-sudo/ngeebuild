import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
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
  Admin3DAsset,
  AiModel,
  AiProvider,
  AiUsageLog,
  ApiConfiguration,
  BulkImportHistoryRecord,
  BulkTextureRecord,
  BuilderProject,
  CreditBalance,
  CreditPackage,
  CreditTransaction,
  CustomDomainRecord,
  DomainVerifyResponse,
  PaymentConfiguration,
  PaymentOrder,
  ProjectFileMap,
  PublishedSite,
  RoleDefinition,
  SubscriptionPlan,
  SystemSettings,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types';
import {
  buildWhatsappUrl,
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
} from '../types';
import {
  formatFirestoreActionError,
  getUtf8ByteLength,
  isValidCustomDomain,
  isValidPublishSlug,
  MAX_PUBLISH_BYTES,
  normalizeCustomDomain,
  slugifyProjectName,
} from '../utils/publishUtils';

export {
  formatFirestoreActionError,
  getUtf8ByteLength,
  isValidCustomDomain,
  isValidPublishSlug,
  MAX_PUBLISH_BYTES,
  normalizeCustomDomain,
  slugifyProjectName,
};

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
        displayName: (user.displayName || user.email?.split('@')[0] || 'NgeeVibe User').slice(0, 100),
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
        displayName: data.displayName || 'NgeeVibe User',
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
      platformName: 'NgeeVibe',
      allowRegistration: true,
      maintenanceMode: false,
      defaultPlanId: 'free',
      welcomeCredits: 100,
      rateLimitPerMinute: 20,
      supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
      supportHours: DEFAULT_SUPPORT_HOURS,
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

export async function fetchPublicSupportSettings(): Promise<{
  supportWhatsapp: string;
  supportHours: string;
}> {
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'global'));
    if (!snap.exists()) {
      return {
        supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
        supportHours: DEFAULT_SUPPORT_HOURS,
      };
    }
    const data = snap.data();
    const rawWa = typeof data.supportWhatsapp === 'string' ? data.supportWhatsapp.trim() : '';
    const rawHours = typeof data.supportHours === 'string' ? data.supportHours.trim() : '';
    return {
      supportWhatsapp: buildWhatsappUrl(rawWa) ? rawWa : DEFAULT_SUPPORT_WHATSAPP,
      supportHours: rawHours || DEFAULT_SUPPORT_HOURS,
    };
  } catch {
    return {
      supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
      supportHours: DEFAULT_SUPPORT_HOURS,
    };
  }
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

    const list: Array<UserProfile & { balance: number }> = [];
    const CHUNK_SIZE = 10;
    for (let i = 0; i < usersSnap.docs.length; i += CHUNK_SIZE) {
      const chunk = usersSnap.docs.slice(i, i + CHUNK_SIZE);
      const chunkResults = await Promise.all(
        chunk.map(async (d) => {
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
      list.push(...chunkResults);
    }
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

export async function syncProjectToFirestore(
  ownerId: string,
  project: BuilderProject,
  deletedPaths?: string[]
): Promise<void> {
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

    if (Array.isArray(deletedPaths) && deletedPaths.length > 0) {
      for (const removedPath of deletedPaths) {
        const safeFileDocId = removedPath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        await deleteDoc(doc(db, 'projects', project.id, 'files', safeFileDocId)).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Project cloud sync skipped:', err);
  }
}

// --- Published Live Sites ---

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
      customDomain: typeof data.customDomain === 'string' && data.customDomain ? data.customDomain : undefined,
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
  if (getUtf8ByteLength(params.html) > MAX_PUBLISH_BYTES) {
    throw new Error('Ukuran hasil build melebihi batas publikasi (395 KB).');
  }

  const siteRef = doc(db, 'published_sites', cleanSlug);
  const title = (params.project.name || '').trim().slice(0, 120) || 'Published App';
  const versionNumber = Math.max(1, params.project.versions.length);
  const prevSlug = params.previousSlug?.trim().toLowerCase();

  try {
    const existing = await getDoc(siteRef);

    if (existing.exists() && existing.data().ownerId !== params.ownerId) {
      throw new Error(`URL "/sites/${cleanSlug}" sudah dipakai pengguna lain. Silakan pilih slug lain.`);
    }

    let carriedCustomDomain: string | undefined =
      existing.exists() && typeof existing.data().customDomain === 'string' && existing.data().customDomain
        ? String(existing.data().customDomain)
        : undefined;

    if (!carriedCustomDomain && prevSlug && prevSlug !== cleanSlug && isValidPublishSlug(prevSlug)) {
      const prevSnap = await getDoc(doc(db, 'published_sites', prevSlug)).catch(() => null);
      if (
        prevSnap?.exists() &&
        prevSnap.data().ownerId === params.ownerId &&
        typeof prevSnap.data().customDomain === 'string' &&
        prevSnap.data().customDomain
      ) {
        carriedCustomDomain = String(prevSnap.data().customDomain);
      }
    }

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
        ...(carriedCustomDomain ? { customDomain: carriedCustomDomain } : {}),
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
        ...(carriedCustomDomain ? { customDomain: carriedCustomDomain } : {}),
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Migrate custom domain pointer and clean up old published record if user renamed slug
    if (prevSlug && prevSlug !== cleanSlug && isValidPublishSlug(prevSlug)) {
      try {
        if (carriedCustomDomain && isValidCustomDomain(carriedCustomDomain)) {
          const domRef = doc(db, 'custom_domains', normalizeCustomDomain(carriedCustomDomain));
          const domSnap = await getDoc(domRef);
          if (domSnap.exists() && domSnap.data().ownerId === params.ownerId) {
            await updateDoc(domRef, {
              slug: cleanSlug,
              projectId: params.project.id,
              updatedAt: serverTimestamp(),
            });
          }
        }
        const oldRef = doc(db, 'published_sites', prevSlug);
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
      customDomain: carriedCustomDomain,
      publishedAt: existing.exists() ? toMillis(existing.data().publishedAt) : Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('URL "/sites/')) {
      throw err;
    }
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

// --- Custom Domains ---

function generateVerificationToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `nv_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function mapCustomDomainDoc(data: Record<string, unknown>): CustomDomainRecord {
  return {
    domain: String(data.domain || ''),
    slug: String(data.slug || ''),
    projectId: String(data.projectId || ''),
    ownerId: String(data.ownerId || ''),
    verificationToken: String(data.verificationToken || ''),
    status: data.status === 'verified' ? 'verified' : 'pending',
    verifiedAt: data.verifiedAt ? toMillis(data.verifiedAt) : undefined,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function fetchCustomDomain(domain: string): Promise<CustomDomainRecord | null> {
  const clean = normalizeCustomDomain(domain);
  if (!isValidCustomDomain(clean)) return null;
  try {
    const snap = await getDoc(doc(db, 'custom_domains', clean));
    if (!snap.exists()) return null;
    return mapCustomDomainDoc(snap.data());
  } catch {
    return null;
  }
}

export async function fetchCustomDomainBySlug(
  ownerId: string,
  slug: string
): Promise<CustomDomainRecord | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!ownerId || !isValidPublishSlug(cleanSlug)) return null;
  try {
    const q = query(
      collection(db, 'custom_domains'),
      where('ownerId', '==', ownerId),
      where('slug', '==', cleanSlug),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return mapCustomDomainDoc(snap.docs[0].data());
  } catch {
    return null;
  }
}

export async function saveCustomDomain(params: {
  ownerId: string;
  projectId: string;
  slug: string;
  domain: string;
  previousDomain?: string;
}): Promise<CustomDomainRecord> {
  const cleanDomain = normalizeCustomDomain(params.domain);
  const cleanSlug = params.slug.trim().toLowerCase();

  if (!isValidCustomDomain(cleanDomain)) {
    throw new Error('Format domain tidak valid (contoh: app.brandkamu.com).');
  }
  if (!isValidPublishSlug(cleanSlug)) {
    throw new Error('Publikasikan situs terlebih dahulu sebelum menambahkan domain kustom.');
  }

  const domainRef = doc(db, 'custom_domains', cleanDomain);

  try {
    const existing = await getDoc(domainRef);
    if (existing.exists() && existing.data().ownerId !== params.ownerId) {
      throw new Error(`Domain "${cleanDomain}" sudah terhubung ke akun lain.`);
    }

    const verificationToken =
      existing.exists() && typeof existing.data().verificationToken === 'string'
        ? existing.data().verificationToken
        : generateVerificationToken();

    if (existing.exists()) {
      await updateDoc(domainRef, {
        slug: cleanSlug,
        projectId: params.projectId,
        status: existing.data().status === 'verified' ? 'verified' : 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(domainRef, {
        domain: cleanDomain,
        slug: cleanSlug,
        projectId: params.projectId,
        ownerId: params.ownerId,
        verificationToken,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Store reference on published_sites doc
    const siteRef = doc(db, 'published_sites', cleanSlug);
    const siteSnap = await getDoc(siteRef);
    if (siteSnap.exists() && siteSnap.data().ownerId === params.ownerId) {
      await updateDoc(siteRef, {
        customDomain: cleanDomain,
        updatedAt: serverTimestamp(),
      });
    }

    // Clean up previous domain mapping owned by this user if changed
    if (params.previousDomain) {
      const prevClean = normalizeCustomDomain(params.previousDomain);
      if (prevClean && prevClean !== cleanDomain && isValidCustomDomain(prevClean)) {
        try {
          const prevRef = doc(db, 'custom_domains', prevClean);
          const prevSnap = await getDoc(prevRef);
          if (prevSnap.exists() && prevSnap.data().ownerId === params.ownerId) {
            await deleteDoc(prevRef);
          }
        } catch {
          // Non-blocking cleanup
        }
      }
    }

    return {
      domain: cleanDomain,
      slug: cleanSlug,
      projectId: params.projectId,
      ownerId: params.ownerId,
      verificationToken,
      status: existing.exists() && existing.data().status === 'verified' ? 'verified' : 'pending',
      verifiedAt: existing.exists() && existing.data().verifiedAt ? toMillis(existing.data().verifiedAt) : undefined,
      createdAt: existing.exists() ? toMillis(existing.data().createdAt) : Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Domain "')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `custom_domains/${cleanDomain}`);
  }
}

export async function markCustomDomainVerified(
  domain: string,
  slug: string,
  projectId: string
): Promise<void> {
  const cleanDomain = normalizeCustomDomain(domain);
  if (!isValidCustomDomain(cleanDomain)) return;
  try {
    await updateDoc(doc(db, 'custom_domains', cleanDomain), {
      slug: slug.trim().toLowerCase(),
      projectId,
      status: 'verified',
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `custom_domains/${cleanDomain}`);
  }
}

export async function removeCustomDomain(domain: string, slug: string): Promise<void> {
  const cleanDomain = normalizeCustomDomain(domain);
  const cleanSlug = slug.trim().toLowerCase();
  try {
    if (isValidCustomDomain(cleanDomain)) {
      await deleteDoc(doc(db, 'custom_domains', cleanDomain));
    }
    if (isValidPublishSlug(cleanSlug)) {
      const siteRef = doc(db, 'published_sites', cleanSlug);
      const siteSnap = await getDoc(siteRef);
      if (siteSnap.exists()) {
        await updateDoc(siteRef, {
          customDomain: '',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `custom_domains/${cleanDomain}`);
  }
}

export async function verifyCustomDomainDns(
  firebaseUser: User,
  domain: string,
  verificationToken: string
): Promise<DomainVerifyResponse> {
  const token = await safeIdToken(firebaseUser);
  const res = await fetch('/api/domains/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      domain: normalizeCustomDomain(domain),
      verificationToken,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as DomainVerifyResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memeriksa DNS domain.');
  }
  return data;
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
      platformName: settings.platformName.trim().slice(0, 80) || 'NgeeVibe',
      allowRegistration: Boolean(settings.allowRegistration),
      maintenanceMode: Boolean(settings.maintenanceMode),
      defaultPlanId: (settings.defaultPlanId || 'free').slice(0, 64),
      welcomeCredits: Math.max(0, Number(settings.welcomeCredits) || 0),
      rateLimitPerMinute: Math.max(1, Number(settings.rateLimitPerMinute) || 20),
      supportWhatsapp: (settings.supportWhatsapp || '').replace(/[^\d+]/g, '').slice(0, 32),
      supportHours: (settings.supportHours || '').trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'settings.update',
      'system_settings',
      'global',
      `Updated settings (name=${settings.platformName}, welcomeCredits=${settings.welcomeCredits}, rateLimit=${settings.rateLimitPerMinute}, wa=${settings.supportWhatsapp ? 'set' : 'empty'})`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_settings/global');
  }
}

export async function updateOwnDisplayName(uid: string, displayName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, 100) || 'NgeeVibe User',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Credit Top-Up Packages & NeetPay QRIS Payment Helpers ---

export const DEFAULT_CREDIT_PACKAGES: Array<Omit<CreditPackage, 'updatedAt'>> = [
  {
    id: 'hemat',
    name: 'Paket Hemat',
    description: 'Cocok buat cobain bikin beberapa landing page & ngobrol santai di Playground AI.',
    credits: 200,
    bonusCredits: 0,
    priceIdr: 25000,
    popular: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'kreator',
    name: 'Paket Kreator',
    description: 'Paling pas buat rutin ngoding, revisi visual, dan eksperimen multi-model AI.',
    credits: 600,
    bonusCredits: 100,
    priceIdr: 65000,
    popular: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'sultan',
    name: 'Paket Sultan',
    description: 'Stok kredit lega buat tim, agensi, dan produksi aplikasi skala besar.',
    credits: 1500,
    bonusCredits: 400,
    priceIdr: 149000,
    popular: false,
    active: true,
    sortOrder: 3,
  },
];

export async function fetchCreditPackages(includeInactive = false): Promise<CreditPackage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'credit_packages'), limit(50)));
    const items: CreditPackage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || d.id),
        description: data.description ? String(data.description) : undefined,
        credits: Number(data.credits ?? 0),
        bonusCredits: Number(data.bonusCredits ?? 0),
        priceIdr: Number(data.priceIdr ?? 0),
        popular: Boolean(data.popular),
        active: Boolean(data.active),
        sortOrder: Number(data.sortOrder ?? 0),
        updatedAt: toMillis(data.updatedAt),
      };
    });
    const filtered = includeInactive ? items : items.filter((p) => p.active);
    return filtered.sort((a, b) => a.sortOrder - b.sortOrder || a.priceIdr - b.priceIdr);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'credit_packages');
    return [];
  }
}

export async function adminSaveCreditPackage(
  actor: UserProfile,
  pkg: Omit<CreditPackage, 'updatedAt'>
): Promise<void> {
  const id = pkg.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  try {
    await setDoc(doc(db, 'credit_packages', id), {
      id,
      name: pkg.name.trim().slice(0, 64),
      description: (pkg.description || '').trim().slice(0, 240),
      credits: Math.max(1, Math.round(pkg.credits)),
      bonusCredits: Math.max(0, Math.round(pkg.bonusCredits)),
      priceIdr: Math.max(1000, Math.round(pkg.priceIdr)),
      popular: Boolean(pkg.popular),
      active: Boolean(pkg.active),
      sortOrder: Math.max(0, Math.round(pkg.sortOrder)),
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'credit_package.save',
      'credit_packages',
      id,
      `Menyimpan paket top-up ${pkg.name} (${pkg.credits}+${pkg.bonusCredits} kr, Rp ${pkg.priceIdr.toLocaleString('id-ID')})`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `credit_packages/${id}`);
  }
}

export async function adminSeedDefaultCreditPackages(actor: UserProfile): Promise<void> {
  for (const pkg of DEFAULT_CREDIT_PACKAGES) {
    await adminSaveCreditPackage(actor, pkg);
  }
}

export async function adminDeleteCreditPackage(actor: UserProfile, packageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'credit_packages', packageId));
    await logAdminActivity(
      actor,
      'credit_package.delete',
      'credit_packages',
      packageId,
      `Menghapus paket top-up ${packageId}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `credit_packages/${packageId}`);
  }
}

export async function fetchPaymentConfiguration(): Promise<PaymentConfiguration | null> {
  try {
    const snap = await getDoc(doc(db, 'payment_configurations', 'neetpay'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      provider: String(data.provider || 'neetpay'),
      baseUrl: String(data.baseUrl || 'https://api.neetpay.web.id'),
      merchantName: String(data.merchantName || 'NgeeVibe'),
      enabled: Boolean(data.enabled),
      qrExpiryMinutes: Number(data.qrExpiryMinutes ?? 30),
      defaultMode: String(data.defaultMode || 'qris'),
      lastTestStatus: (data.lastTestStatus as 'untested' | 'ok' | 'error') || 'untested',
      lastTestMessage: data.lastTestMessage ? String(data.lastTestMessage) : undefined,
      updatedAt: toMillis(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'payment_configurations/neetpay');
    return null;
  }
}

export async function adminSavePaymentConfiguration(
  actor: UserProfile,
  config: Omit<PaymentConfiguration, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'payment_configurations', config.id), {
      id: config.id,
      provider: config.provider.slice(0, 32),
      baseUrl: config.baseUrl.trim().slice(0, 240),
      merchantName: config.merchantName.trim().slice(0, 100) || 'NgeeVibe',
      enabled: Boolean(config.enabled),
      qrExpiryMinutes: Math.min(1440, Math.max(5, Math.round(config.qrExpiryMinutes || 30))),
      defaultMode: 'qris',
      lastTestStatus: config.lastTestStatus,
      ...(config.lastTestMessage ? { lastTestMessage: config.lastTestMessage.slice(0, 300) } : {}),
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'payment_config.update',
      'payment_configurations',
      config.id,
      `Memperbarui konfigurasi NeetPay (${config.baseUrl}, aktif=${config.enabled})`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payment_configurations/${config.id}`);
  }
}

function mapPaymentOrder(id: string, data: Record<string, unknown>): PaymentOrder {
  return {
    id,
    userId: String(data.userId || ''),
    userName: String(data.userName || 'Pengguna'),
    orderType: data.orderType === 'subscription' ? 'subscription' : 'credit_topup',
    targetId: String(data.targetId || ''),
    targetName: String(data.targetName || ''),
    amountIdr: Number(data.amountIdr ?? 0),
    creditsToGrant: Number(data.creditsToGrant ?? 0),
    targetRole: data.targetRole ? (String(data.targetRole) as PaymentOrder['targetRole']) : undefined,
    paymentMethod: 'qris',
    provider: String(data.provider || 'neetpay'),
    providerTxId: data.providerTxId ? String(data.providerTxId) : undefined,
    qrString: data.qrString ? String(data.qrString) : undefined,
    qrImageUrl: data.qrImageUrl ? String(data.qrImageUrl) : undefined,
    checkoutUrl: data.checkoutUrl ? String(data.checkoutUrl) : undefined,
    status: (data.status as PaymentOrder['status']) || 'pending',
    fulfilled: Boolean(data.fulfilled),
    expiresAt: toMillis(data.expiresAt),
    paidAt: data.paidAt ? toMillis(data.paidAt) : undefined,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function createPendingPaymentOrder(
  order: Omit<PaymentOrder, 'createdAt' | 'updatedAt' | 'paidAt' | 'status' | 'fulfilled'>
): Promise<void> {
  const payload: Record<string, unknown> = {
    id: order.id,
    userId: order.userId,
    userName: order.userName.slice(0, 100) || 'Pengguna',
    orderType: order.orderType,
    targetId: order.targetId.slice(0, 64),
    targetName: order.targetName.slice(0, 100),
    amountIdr: Math.max(1000, Math.round(order.amountIdr)),
    creditsToGrant: Math.max(0, Math.round(order.creditsToGrant)),
    paymentMethod: 'qris',
    provider: order.provider.slice(0, 32),
    status: 'pending',
    fulfilled: false,
    expiresAt: Timestamp.fromMillis(order.expiresAt),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (order.targetRole) payload.targetRole = order.targetRole;
  if (order.providerTxId) payload.providerTxId = order.providerTxId.slice(0, 128);
  if (order.qrString) payload.qrString = order.qrString.slice(0, 2000);
  if (order.qrImageUrl) payload.qrImageUrl = order.qrImageUrl.slice(0, 500);
  if (order.checkoutUrl) payload.checkoutUrl = order.checkoutUrl.slice(0, 500);

  try {
    await setDoc(doc(db, 'payment_orders', order.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payment_orders/${order.id}`);
  }
}

export async function fetchUserPaymentOrders(userId: string): Promise<PaymentOrder[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'payment_orders'), where('userId', '==', userId), limit(50))
    );
    return snap.docs
      .map((d) => mapPaymentOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payment_orders');
    return [];
  }
}

export async function fetchAllPaymentOrders(): Promise<PaymentOrder[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payment_orders'), limit(200)));
    return snap.docs
      .map((d) => mapPaymentOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payment_orders');
    return [];
  }
}

export async function markPaymentOrderExpired(orderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'payment_orders', orderId), {
      status: 'expired',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore benign race if admin already marked paid
  }
}

export async function adminUpdatePaymentOrderStatus(
  actor: UserProfile,
  orderId: string,
  status: 'pending' | 'expired' | 'failed'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payment_orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity(
      actor,
      'payment_order.status',
      'payment_orders',
      orderId,
      `Mengubah status order QRIS menjadi ${status}`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payment_orders/${orderId}`);
  }
}

export async function adminFulfillPaymentOrder(
  actor: UserProfile,
  order: PaymentOrder
): Promise<{ alreadyFulfilled: boolean }> {
  const orderRef = doc(db, 'payment_orders', order.id);
  const balRef = doc(db, 'credit_balances', order.userId);
  const userRef = doc(db, 'users', order.userId);
  const subRef = doc(db, 'subscriptions', order.userId);
  const txRef = doc(db, 'credit_transactions', makeDocId('txpay'));

  let alreadyFulfilled = false;
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Pesanan tidak ditemukan.');
      const existingOrder = orderSnap.data();
      if (existingOrder.fulfilled === true) {
        alreadyFulfilled = true;
        return;
      }

      const balSnap = await tx.get(balRef);
      const userSnap = await tx.get(userRef);

      const curBal = balSnap.exists() ? Number(balSnap.data().balance ?? 0) : 0;
      const curGranted = balSnap.exists() ? Number(balSnap.data().totalGranted ?? 0) : 0;
      const curSpent = balSnap.exists() ? Number(balSnap.data().totalSpent ?? 0) : 0;
      const grant = Math.max(0, Number(order.creditsToGrant ?? 0));
      const nextBal = Math.round((curBal + grant) * 100) / 100;

      if (grant > 0) {
        tx.set(balRef, {
          userId: order.userId,
          balance: nextBal,
          totalGranted: Math.round((curGranted + grant) * 100) / 100,
          totalSpent: curSpent,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: order.userId,
          type: order.orderType === 'subscription' ? 'plan_bonus' : 'topup',
          amount: grant,
          balanceAfter: nextBal,
          requestId: order.id,
          note: `${order.orderType === 'subscription' ? 'Bonus paket' : 'Top-up QRIS'} ${order.targetName} (Rp ${order.amountIdr.toLocaleString('id-ID')})`,
          actorId: actor.uid,
          createdAt: serverTimestamp(),
        });
      }

      if (order.orderType === 'subscription' && userSnap.exists()) {
        const curRole = String(userSnap.data().role || 'free');
        const nextRole =
          curRole === 'super_admin' || curRole === 'admin'
            ? curRole
            : order.targetRole || curRole;
        tx.update(userRef, {
          role: nextRole,
          planId: order.targetId,
          updatedAt: serverTimestamp(),
        });
        tx.set(subRef, {
          userId: order.userId,
          planId: order.targetId,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(orderRef, {
        status: 'paid',
        fulfilled: true,
        paidAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    if (!alreadyFulfilled) {
      await logAdminActivity(
        actor,
        'payment_order.fulfill',
        'payment_orders',
        order.id,
        `Konfirmasi lunas QRIS ${order.orderType} ${order.targetName} untuk ${order.userName} (Rp ${order.amountIdr.toLocaleString('id-ID')})`
      );
    }
    return { alreadyFulfilled };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payment_orders/${order.id}`);
    return { alreadyFulfilled: false };
  }
}

// --- Admin 3D Asset Library Store ---
export async function fetchAdmin3DAssets(): Promise<Admin3DAsset[]> {
  try {
    const q = query(collection(db, 'admin_3d_assets'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        name: data.name || '',
        description: data.description || '',
        category: data.category || 'prop',
        source: data.source || '',
        license: data.license || '',
        attribution: data.attribution || '',
        format: data.format || 'glb',
        fileSize: Number(data.fileSize) || 0,
        fileUrl: data.fileUrl || '',
        thumbnailUrl: data.thumbnailUrl || '',
        tags: Array.isArray(data.tags) ? data.tags : [],
        validationStatus: data.validationStatus || 'pending',
        validationMessage: data.validationMessage || '',
        ...(data.validationSummary && typeof data.validationSummary === 'object'
          ? { validationSummary: data.validationSummary }
          : {}),
        extractedFilesCount: Number(data.extractedFilesCount) || 1,
        ...(typeof data.sha256 === 'string' && data.sha256 ? { sha256: data.sha256 } : {}),
        ...(typeof data.importId === 'string' && data.importId ? { importId: data.importId } : {}),
        ...(typeof data.relativePath === 'string' && data.relativePath ? { relativePath: data.relativePath } : {}),
        ...(typeof data.assetKind === 'string' && data.assetKind
          ? { assetKind: data.assetKind as Admin3DAsset['assetKind'] }
          : {}),
        ...(typeof data.animationOnly === 'boolean' ? { animationOnly: data.animationOnly } : {}),
        ...(Array.isArray(data.linkedTextureUrls) ? { linkedTextureUrls: data.linkedTextureUrls } : {}),
        ...(Array.isArray(data.linkedMaterialUrls) ? { linkedMaterialUrls: data.linkedMaterialUrls } : {}),
        ...(typeof data.skeletonStandard === 'string' && data.skeletonStandard
          ? { skeletonStandard: data.skeletonStandard }
          : {}),
        ...(typeof data.licenseApproved === 'boolean' ? { licenseApproved: data.licenseApproved } : {}),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_3d_assets');
    return [];
  }
}

export async function adminSave3DAsset(
  actor: UserProfile,
  asset: Partial<Pick<Admin3DAsset, 'id'>> & Omit<Admin3DAsset, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  try {
    const assetId = asset.id || `asset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const ref = doc(db, 'admin_3d_assets', assetId);
    const now = serverTimestamp();
    const summarySrc = asset.validationSummary;
    const validationSummary = summarySrc
      ? {
          meshCount: Math.max(0, Number(summarySrc.meshCount) || 0),
          vertexCount: Math.max(0, Number(summarySrc.vertexCount) || 0),
          polygonCount: Math.max(0, Number(summarySrc.polygonCount) || 0),
          materialCount: Math.max(0, Number(summarySrc.materialCount) || 0),
          textureCount: Math.max(0, Number(summarySrc.textureCount) || 0),
          hasSkeleton: Boolean(summarySrc.hasSkeleton),
          jointCount: Math.max(0, Number(summarySrc.jointCount) || 0),
          animationClips: Array.isArray(summarySrc.animationClips)
            ? summarySrc.animationClips.slice(0, 50).map((c) => String(c).slice(0, 80))
            : [],
          boundingBoxSize: Array.isArray(summarySrc.boundingBoxSize) && summarySrc.boundingBoxSize.length === 3
            ? summarySrc.boundingBoxSize.map((n) => Number(n) || 0)
            : null,
          warningsCount: Math.max(0, Number(summarySrc.warningsCount) || 0),
          errorsCount: Math.max(0, Number(summarySrc.errorsCount) || 0),
          missingDependenciesCount: Math.max(0, Number(summarySrc.missingDependenciesCount) || 0),
          validatedAt: Math.max(0, Number(summarySrc.validatedAt) || Date.now()),
        }
      : undefined;

    const payload: Record<string, unknown> = {
      id: assetId,
      name: asset.name.trim().slice(0, 120),
      description: (asset.description || '').trim().slice(0, 500),
      category: asset.category,
      source: (asset.source || '').trim().slice(0, 120),
      license: (asset.license || 'CC0 / Public Domain').trim().slice(0, 80),
      attribution: (asset.attribution || '').trim().slice(0, 200),
      format: asset.format,
      fileSize: Math.max(0, Number(asset.fileSize) || 0),
      fileUrl: asset.fileUrl.trim().slice(0, 500),
      thumbnailUrl: (asset.thumbnailUrl || '').trim().slice(0, 500),
      tags: Array.isArray(asset.tags)
        ? asset.tags.map((t) => t.trim()).filter(Boolean).slice(0, 20)
        : [],
      // Default to 'pending' (never mark 'valid' blindly on save!)
      validationStatus: asset.validationStatus || 'pending',
      validationMessage: (asset.validationMessage || 'Menunggu proses validasi model 3D.').trim().slice(0, 500),
      extractedFilesCount: Math.max(1, Number(asset.extractedFilesCount) || 1),
      updatedAt: now,
    };
    if (validationSummary) {
      payload.validationSummary = validationSummary;
    }
    if (typeof asset.sha256 === 'string' && asset.sha256.trim()) {
      payload.sha256 = asset.sha256.trim().slice(0, 64);
    }
    if (typeof asset.importId === 'string' && asset.importId.trim()) {
      payload.importId = asset.importId.trim().slice(0, 128);
    }
    if (typeof asset.relativePath === 'string' && asset.relativePath.trim()) {
      payload.relativePath = asset.relativePath.trim().slice(0, 300);
    }
    const allowedAssetKinds = new Set([
      'model', 'character', 'animation', 'vehicle', 'architecture',
      'environment', 'weapon', 'prop', 'texture', 'material',
    ]);
    if (asset.assetKind && allowedAssetKinds.has(asset.assetKind)) {
      payload.assetKind = asset.assetKind;
    }
    if (typeof asset.animationOnly === 'boolean') {
      payload.animationOnly = asset.animationOnly;
    }
    if (Array.isArray(asset.linkedTextureUrls)) {
      payload.linkedTextureUrls = asset.linkedTextureUrls
        .map((u) => String(u).trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 30);
    }
    if (Array.isArray(asset.linkedMaterialUrls)) {
      payload.linkedMaterialUrls = asset.linkedMaterialUrls
        .map((u) => String(u).trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (typeof asset.skeletonStandard === 'string' && asset.skeletonStandard.trim()) {
      payload.skeletonStandard = asset.skeletonStandard.trim().slice(0, 64);
    }
    if (typeof asset.licenseApproved === 'boolean') {
      payload.licenseApproved = asset.licenseApproved;
    }

    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: now });
      await logAdminActivity(actor, '3d_asset.create', 'admin_3d_assets', assetId, `Menambah asset 3D "${asset.name}" (${asset.category})`);
    } else {
      await updateDoc(ref, payload);
      await logAdminActivity(actor, '3d_asset.update', 'admin_3d_assets', assetId, `Memperbarui asset 3D "${asset.name}"`);
    }
    return assetId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'admin_3d_assets');
    throw err;
  }
}

export async function adminDelete3DAsset(actor: UserProfile, assetId: string): Promise<void> {
  try {
    const ref = doc(db, 'admin_3d_assets', assetId);
    await deleteDoc(ref);
    await logAdminActivity(actor, '3d_asset.delete', 'admin_3d_assets', assetId, `Menghapus asset 3D ${assetId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admin_3d_assets/${assetId}`);
    throw err;
  }
}

export async function fetchAssetImportHistory(): Promise<BulkImportHistoryRecord[]> {
  try {
    const q = query(collection(db, 'asset_imports'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const registeredModels = Math.max(0, Number(data.registeredModels) || 0);
      const registeredTextures = Math.max(0, Number(data.registeredTextures) || 0);
      const skippedDuplicates = Math.max(0, Number(data.skippedDuplicates) || 0);
      const failedFiles = Math.max(0, Number(data.failedFiles) || 0);
      return {
        id: data.id || d.id,
        sourceType: data.sourceType === 'zip' ? 'zip' : 'github',
        sourceUrl: String(data.sourceUrl || ''),
        repositoryName: String(data.repositoryName || ''),
        branch: String(data.branch || ''),
        commitSha: String(data.commitSha || ''),
        license: String(data.license || ''),
        attribution: String(data.attribution || ''),
        status: data.status === 'partial' || data.status === 'failed' ? data.status : 'completed',
        actorId: String(data.actorId || ''),
        actorEmail: '',
        stats: {
          totalFilesInArchive: 0,
          scannedSupportedFiles: registeredModels + registeredTextures + skippedDuplicates + failedFiles,
          registeredModels,
          registeredCharacters: 0,
          registeredAnimations: 0,
          registeredVehicles: 0,
          registeredEnvironments: 0,
          registeredProps: 0,
          registeredTextures,
          registeredMaterials: 0,
          skippedDuplicates,
          failedFiles,
          linkedTexturePairs: 0,
          totalBytesStored: 0,
        },
        warnings: [],
        errors: [],
        failedFileDetails: [],
        durationMs: 0,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'asset_imports');
    return [];
  }
}

export async function saveAssetImportHistory(
  actor: UserProfile,
  record: BulkImportHistoryRecord
): Promise<void> {
  try {
    const id = record.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const ref = doc(db, 'asset_imports', id);
    const now = serverTimestamp();
    const payload = {
      id,
      sourceType: record.sourceType === 'zip' ? 'zip' : 'github',
      sourceUrl: (record.sourceUrl || 'upload://zip').trim().slice(0, 500),
      repositoryName: (record.repositoryName || 'unknown').trim().slice(0, 160),
      branch: (record.branch || '').trim().slice(0, 80),
      commitSha: (record.commitSha || '').trim().slice(0, 64),
      license: (record.license || '').trim().slice(0, 80),
      attribution: (record.attribution || '').trim().slice(0, 200),
      status: record.status === 'partial' || record.status === 'failed' ? record.status : 'completed',
      actorId: actor.uid.slice(0, 128),
      registeredModels: Math.max(0, Number(record.stats?.registeredModels) || 0),
      registeredTextures: Math.max(0, Number(record.stats?.registeredTextures) || 0),
      skippedDuplicates: Math.max(0, Number(record.stats?.skippedDuplicates) || 0),
      failedFiles: Math.max(0, Number(record.stats?.failedFiles) || 0),
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(ref, payload, { merge: false });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `asset_imports/${record.id}`);
    throw err;
  }
}

export async function fetchAssetTextures(): Promise<BulkTextureRecord[]> {
  try {
    const q = query(collection(db, 'asset_textures'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        importId: String(data.importId || ''),
        name: String(data.name || ''),
        relativePath: String(data.relativePath || ''),
        fileUrl: String(data.fileUrl || ''),
        format: String(data.format || 'png'),
        fileSize: Math.max(0, Number(data.fileSize) || 0),
        sha256: String(data.sha256 || ''),
        textureRole: (data.textureRole || 'unknown') as BulkTextureRecord['textureRole'],
        source: '',
        license: String(data.license || ''),
        attribution: '',
        linkedModelIds: [],
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'asset_textures');
    return [];
  }
}

export async function saveAssetTextureRecord(tex: BulkTextureRecord): Promise<void> {
  try {
    const id = tex.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const importId = (tex.importId || 'bulk').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const ref = doc(db, 'asset_textures', id);
    const now = serverTimestamp();
    const payload = {
      id,
      importId,
      name: (tex.name || 'texture').trim().slice(0, 120),
      relativePath: (tex.relativePath || '').trim().slice(0, 300),
      fileUrl: (tex.fileUrl || '').trim().slice(0, 500),
      format: (tex.format || 'png').trim().slice(0, 16),
      fileSize: Math.max(0, Number(tex.fileSize) || 0),
      sha256: (tex.sha256 || 'unknown').trim().slice(0, 64),
      textureRole: (tex.textureRole || 'unknown').trim().slice(0, 32),
      license: (tex.license || '').trim().slice(0, 80),
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(ref, payload, { merge: false });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `asset_textures/${tex.id}`);
    throw err;
  }
}
