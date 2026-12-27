import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Box,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  CreditCard,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { User } from 'firebase/auth';
import type {
  ActivityLog,
  Admin3DAsset,
  AdminPaymentConfigStatus,
  AiModel,
  AiUsageLog,
  ApiConfiguration,
  CreditPackage,
  CreditTransaction,
  GatewayStatusResponse,
  PaymentConfiguration,
  PaymentOrder,
  PlanTier,
  RoleDefinition,
  SubscriptionPlan,
  SystemSettings,
  UserProfile,
  UserRole,
  UserStatus,
} from '../types';
import {
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
  formatRupiah,
  formatWhatsappDisplay,
  getPlanPriceIdr,
} from '../types';
import {
  adminAdjustUserCredits,
  adminDeleteAiModel,
  adminDeleteCreditPackage,
  adminFulfillPaymentOrder,
  adminSaveAiModel,
  adminSaveApiConfig,
  adminSaveCreditPackage,
  adminSavePaymentConfiguration,
  adminSavePlan,
  adminSaveSystemSettings,
  adminSeedDefaultCreditPackages,
  adminUpdatePaymentOrderStatus,
  adminUpdateUser,
  fetchActivityLogs,
  fetchAdminUsers,
  fetchAiCatalog,
  fetchAllPaymentOrders,
  fetchApiConfigurations,
  fetchCreditPackages,
  fetchCreditTransactions,
  fetchPaymentConfiguration,
  fetchProjectsFromDb,
  fetchUsageLogs,
  fetchAdmin3DAssets,
  safeIdToken,
} from '../services/saasStore';
import { formatRelativeTime } from '../utils/storage';
import { AdminAssetLibraryView } from './AdminAssetLibraryView';

type AdminSection =
  | 'overview'
  | 'users'
  | 'roles'
  | 'ai_engine'
  | 'api_config'
  | 'credits'
  | 'plans'
  | 'payments'
  | 'analytics'
  | 'projects'
  | 'logs'
  | 'settings'
  | 'asset_library';

interface AdminDashboardProps {
  firebaseUser: User;
  profile: UserProfile;
  onBackHome: () => void;
  onOpenUserDashboard: () => void;
  onCatalogUpdated: () => void;
}

const CHART_COLORS = ['#2563eb', '#0f766e', '#7c3aed', '#d97706', '#dc2626'];

export function AdminDashboard({
  firebaseUser,
  profile,
  onBackHome,
  onOpenUserDashboard,
  onCatalogUpdated,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Real Firestore data
  const [users, setUsers] = useState<Array<UserProfile & { balance: number }>>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [models, setModels] = useState<AiModel[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [apiConfigs, setApiConfigs] = useState<ApiConfiguration[]>([]);
  const [usageLogs, setUsageLogs] = useState<AiUsageLog[]>([]);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [projects, setProjects] = useState<
    Array<{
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
    }>
  >([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusResponse | null>(null);
  const [admin3DAssets, setAdmin3DAssets] = useState<Admin3DAsset[]>([]);

  // Filters & interactive forms
  const [userSearch, setUserSearch] = useState('');
  const [creditModalUser, setCreditModalUser] = useState<(UserProfile & { balance: number }) | null>(null);
  const [creditDelta, setCreditDelta] = useState('100');
  const [creditNote, setCreditNote] = useState('');

  const [newModelForm, setNewModelForm] = useState({
    id: '',
    modelId: '',
    providerId: 'bankai',
    displayName: '',
    description: '',
    creditCostPerRequest: '2',
    creditPer1kTokens: '1',
    minTier: 'free' as PlanTier,
    maxTokens: '16384',
    enabled: true,
    isDefault: false,
  });

  const [testingModelKey, setTestingModelKey] = useState<string | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const [apiForm, setApiForm] = useState({
    baseUrl: 'https://bankai.web.id/api',
    defaultModelId: 'auto',
    streamingEnabled: true,
    retryAttempts: 2,
    timeoutMs: 90000,
  });

  const [settingsForm, setSettingsForm] = useState({
    platformName: 'NgeeVibe',
    allowRegistration: true,
    maintenanceMode: false,
    defaultPlanId: 'free',
    welcomeCredits: 100,
    rateLimitPerMinute: 20,
    supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
    supportHours: DEFAULT_SUPPORT_HOURS,
  });

  // Payments / NeetPay QRIS state
  const [creditPackages, setCreditPackages] = useState<CreditPackage[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrder[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfiguration | null>(null);
  const [serverPaymentStatus, setServerPaymentStatus] = useState<AdminPaymentConfigStatus | null>(null);
  const [verifiedPaidIds, setVerifiedPaidIds] = useState<Set<string>>(new Set());
  const [paymentForm, setPaymentForm] = useState({
    baseUrl: 'https://api.neetpay.web.id',
    merchantName: 'NgeeVibe',
    qrExpiryMinutes: 30,
    enabled: true,
    apiKey: '',
    webhookSecret: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [testingPayment, setTestingPayment] = useState(false);
  const [syncingPaidOrders, setSyncingPaidOrders] = useState(false);
  const [fulfillingOrderId, setFulfillingOrderId] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [showWebhookInput, setShowWebhookInput] = useState(false);
  const [pkgForm, setPkgForm] = useState({
    id: '',
    name: '',
    description: '',
    credits: '200',
    bonusCredits: '0',
    priceIdr: '25000',
    sortOrder: '1',
    popular: false,
    active: true,
  });
  const [savingPkg, setSavingPkg] = useState(false);

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uList, catalog, configs, uLogs, txs, acts, projs, pkgs, orders, payCfg, assets3D] = await Promise.all([
        fetchAdminUsers(),
        fetchAiCatalog(),
        fetchApiConfigurations(),
        fetchUsageLogs(),
        fetchCreditTransactions(),
        fetchActivityLogs(),
        fetchProjectsFromDb(),
        fetchCreditPackages(true),
        fetchAllPaymentOrders(),
        fetchPaymentConfiguration(),
        fetchAdmin3DAssets(),
      ]);
      setUsers(uList);
      setRoles(catalog.roles);
      setModels(catalog.models);
      setPlans(catalog.plans);
      setApiConfigs(configs);
      setUsageLogs(uLogs);
      setTransactions(txs);
      setActivityLogs(acts);
      setProjects(projs);
      setSettings(catalog.settings);
      setCreditPackages(pkgs);
      setPaymentOrders(orders);
      setPaymentConfig(payCfg);
      setAdmin3DAssets(assets3D);

      if (payCfg) {
        setPaymentForm((prev) => ({
          ...prev,
          baseUrl: payCfg.baseUrl,
          merchantName: payCfg.merchantName,
          qrExpiryMinutes: payCfg.qrExpiryMinutes,
          enabled: payCfg.enabled,
        }));
      }

      const bankaiCfg = configs.find((c) => c.id === 'bankai');
      if (bankaiCfg) {
        setApiForm({
          baseUrl: bankaiCfg.baseUrl,
          defaultModelId: bankaiCfg.defaultModelId,
          streamingEnabled: bankaiCfg.streamingEnabled,
          retryAttempts: bankaiCfg.retryAttempts,
          timeoutMs: bankaiCfg.timeoutMs,
        });
      }
      if (catalog.settings) {
        setSettingsForm({
          platformName: catalog.settings.platformName,
          allowRegistration: catalog.settings.allowRegistration,
          maintenanceMode: catalog.settings.maintenanceMode,
          defaultPlanId: catalog.settings.defaultPlanId,
          welcomeCredits: catalog.settings.welcomeCredits,
          rateLimitPerMinute: catalog.settings.rateLimitPerMinute,
          supportWhatsapp: catalog.settings.supportWhatsapp || DEFAULT_SUPPORT_WHATSAPP,
          supportHours: catalog.settings.supportHours || DEFAULT_SUPPORT_HOURS,
        });
      }

      const token = await safeIdToken(firebaseUser);
      if (token) {
        const headers = { Authorization: `Bearer ${token}` };
        const [gwRes, payRes, verRes] = await Promise.all([
          fetch('/api/gateway/status', { headers }),
          fetch('/api/payments/admin/config', { headers }),
          fetch('/api/payments/admin/verified', { headers }),
        ]);
        if (gwRes.ok) {
          setGatewayStatus((await gwRes.json()) as GatewayStatusResponse);
        }
        if (payRes.ok) {
          const cfgStatus = (await payRes.json()) as AdminPaymentConfigStatus;
          setServerPaymentStatus(cfgStatus);
          if (!payCfg) {
            setPaymentForm((prev) => ({
              ...prev,
              baseUrl: cfgStatus.baseUrl,
              merchantName: cfgStatus.merchantName,
              qrExpiryMinutes: cfgStatus.qrExpiryMinutes,
            }));
          }
        }
        if (verRes.ok) {
          const verData = (await verRes.json()) as {
            paidOrders?: Array<{ orderId: string }>;
          };
          setVerifiedPaidIds(new Set((verData.paidOrders || []).map((o) => o.orderId)));
        }
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [firebaseUser]);

  // Derived real analytics from Firestore
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeUsers = users.filter((u) => u.status === 'active').length;
    const totalTokens = usageLogs.reduce((sum, l) => sum + l.totalTokens, 0);
    const requestsToday = usageLogs.filter(
      (l) => new Date(l.createdAt).toISOString().slice(0, 10) === todayStr
    ).length;
    const creditsDistributed = transactions
      .filter((t) => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);
    const totalCreditsHeld = users.reduce((sum, u) => sum + (u.balance || 0), 0);
    return {
      totalUsers: users.length,
      activeUsers,
      totalProjects: projects.length,
      totalRequests: usageLogs.length,
      totalTokens,
      requestsToday,
      creditsDistributed,
      totalCreditsHeld,
    };
  }, [users, usageLogs, projects, transactions]);

  const dailyUsageSeries = useMemo(() => {
    const map = new Map<string, { day: string; requests: number; tokens: number }>();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      map.set(d.toISOString().slice(0, 10), {
        day: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        requests: 0,
        tokens: 0,
      });
    }
    usageLogs.forEach((l) => {
      const key = new Date(l.createdAt).toISOString().slice(0, 10);
      const bucket = map.get(key);
      if (bucket) {
        bucket.requests += 1;
        bucket.tokens += l.totalTokens;
      }
    });
    return Array.from(map.values());
  }, [usageLogs]);

  const modelPopularity = useMemo(() => {
    const map = new Map<string, number>();
    usageLogs.forEach((l) => {
      map.set(l.modelId, (map.get(l.modelId) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [usageLogs]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  // Handlers
  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditModalUser) return;
    const amount = Number(creditDelta);
    if (!Number.isFinite(amount) || amount === 0) return;
    try {
      await adminAdjustUserCredits(profile, creditModalUser.uid, amount, creditNote);
      notify('ok', `Kredit untuk ${creditModalUser.displayName} disesuaikan ${amount > 0 ? `+${amount}` : amount}.`);
      setCreditModalUser(null);
      setCreditNote('');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyesuaikan kredit.');
    }
  };

  const handleUpdateUserField = async (
    uid: string,
    updates: { role?: UserRole; status?: UserStatus; planId?: string }
  ) => {
    try {
      await adminUpdateUser(profile, uid, updates);
      notify('ok', 'Data pengguna diperbarui.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
    }
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanModelId = newModelForm.modelId.trim();
    if (!cleanModelId || !newModelForm.displayName.trim()) return;
    const docId =
      newModelForm.id.trim() ||
      `${newModelForm.providerId}_${cleanModelId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      await adminSaveAiModel(profile, {
        id: docId,
        modelId: cleanModelId,
        providerId: newModelForm.providerId,
        displayName: newModelForm.displayName.trim(),
        description: newModelForm.description.trim(),
        enabled: newModelForm.enabled,
        isDefault: newModelForm.isDefault,
        creditCostPerRequest: Math.max(0, Number(newModelForm.creditCostPerRequest) || 0),
        creditPer1kTokens: Math.max(0, Number(newModelForm.creditPer1kTokens) || 0),
        minTier: newModelForm.minTier,
        maxTokens: Math.max(512, Number(newModelForm.maxTokens) || 16384),
      });
      notify('ok', `Model ${newModelForm.displayName} disimpan.`);
      setNewModelForm({
        id: '',
        modelId: '',
        providerId: 'bankai',
        displayName: '',
        description: '',
        creditCostPerRequest: '2',
        creditPer1kTokens: '1',
        minTier: 'free',
        maxTokens: '16384',
        enabled: true,
        isDefault: false,
      });
      await loadAll();
      onCatalogUpdated();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan model.');
    }
  };

  const handleTestConnection = async (providerId: string, modelId: string) => {
    const key = `${providerId}:${modelId}`;
    setTestingModelKey(key);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetch('/api/gateway/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          providerId,
          modelId,
          baseUrl: providerId === 'bankai' ? apiForm.baseUrl : undefined,
        }),
      });
      const result = (await res.json()) as { ok: boolean; latencyMs: number; message: string };
      notify(result.ok ? 'ok' : 'err', result.message);

      if (providerId === 'bankai') {
        await adminSaveApiConfig(profile, {
          id: 'bankai',
          providerId: 'bankai',
          baseUrl: apiForm.baseUrl,
          defaultModelId: apiForm.defaultModelId,
          streamingEnabled: apiForm.streamingEnabled,
          retryAttempts: apiForm.retryAttempts,
          timeoutMs: apiForm.timeoutMs,
          lastTestStatus: result.ok ? 'ok' : 'error',
          lastTestMessage: result.message.slice(0, 300),
          lastTestLatencyMs: result.latencyMs || 0,
        });
        await loadAll();
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Uji koneksi gagal.');
    } finally {
      setTestingModelKey(null);
    }
  };

  const handleDiscoverBankAiModels = async () => {
    setDiscovering(true);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetch('/api/gateway/models', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ providerId: 'bankai', baseUrl: apiForm.baseUrl }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        models: Array<{ id: string; displayName: string }>;
        message: string;
      };
      notify(data.ok ? 'ok' : 'err', data.message);
      if (data.models.length > 0) {
        const first = data.models[0];
        setNewModelForm((prev) => ({
          ...prev,
          providerId: 'bankai',
          modelId: first.id,
          displayName: first.displayName,
        }));
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mendeteksi model BankAI.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleSaveApiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveApiConfig(profile, {
        id: 'bankai',
        providerId: 'bankai',
        baseUrl: apiForm.baseUrl.trim(),
        defaultModelId: apiForm.defaultModelId.trim() || 'auto',
        streamingEnabled: apiForm.streamingEnabled,
        retryAttempts: Math.min(5, Math.max(0, Number(apiForm.retryAttempts) || 0)),
        timeoutMs: Math.min(120000, Math.max(5000, Number(apiForm.timeoutMs) || 90000)),
        lastTestStatus: apiConfigs.find((c) => c.id === 'bankai')?.lastTestStatus || 'untested',
        lastTestMessage: apiConfigs.find((c) => c.id === 'bankai')?.lastTestMessage,
        lastTestLatencyMs: apiConfigs.find((c) => c.id === 'bankai')?.lastTestLatencyMs || 0,
      });
      notify('ok', 'Konfigurasi API disimpan.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi API.');
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveSystemSettings(profile, settingsForm);
      notify('ok', 'Pengaturan sistem & WhatsApp CS diperbarui.');
      await loadAll();
      onCatalogUpdated?.();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memperbarui pengaturan.');
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.role !== 'super_admin') {
      notify('err', 'Hanya Super Admin yang bisa mengubah pengaturan NeetPay.');
      return;
    }
    setSavingPayment(true);
    try {
      const token = await safeIdToken(firebaseUser);
      let savedMask = '';
      if (token) {
        const payload: Record<string, unknown> = {
          baseUrl: paymentForm.baseUrl.trim(),
          merchantName: paymentForm.merchantName.trim() || 'NgeeVibe',
          qrExpiryMinutes: Math.min(1440, Math.max(5, Number(paymentForm.qrExpiryMinutes) || 30)),
        };
        if (paymentForm.apiKey.trim()) payload.apiKey = paymentForm.apiKey.trim();
        if (paymentForm.webhookSecret.trim()) payload.webhookSecret = paymentForm.webhookSecret.trim();

        const res = await fetch('/api/payments/admin/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          config?: AdminPaymentConfigStatus;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menyimpan konfigurasi NeetPay di server.');
        }
        if (data.config) {
          setServerPaymentStatus(data.config);
          if (data.config.apiKeyConfigured) {
            savedMask = data.config.apiKeyMasked;
          }
        }
      }

      await adminSavePaymentConfiguration(profile, {
        id: 'neetpay',
        provider: 'neetpay',
        baseUrl: paymentForm.baseUrl.trim(),
        merchantName: paymentForm.merchantName.trim() || 'NgeeVibe',
        enabled: paymentForm.enabled,
        qrExpiryMinutes: Math.min(1440, Math.max(5, Number(paymentForm.qrExpiryMinutes) || 30)),
        defaultMode: 'qris',
        lastTestStatus: paymentConfig?.lastTestStatus || 'untested',
        lastTestMessage: paymentConfig?.lastTestMessage,
      });

      setPaymentForm((prev) => ({ ...prev, apiKey: '', webhookSecret: '' }));
      setShowApiKeyInput(false);
      setShowWebhookInput(false);
      notify(
        'ok',
        savedMask
          ? `Pengaturan NeetPay disimpan. API Key aktif: ${savedMask}`
          : 'Pengaturan NeetPay QRIS berhasil disimpan.'
      );
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan NeetPay.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleClearNeetPaySecret = async (field: 'apiKey' | 'webhookSecret') => {
    if (profile.role !== 'super_admin') return;
    setSavingPayment(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch('/api/payments/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          field === 'apiKey' ? { clearApiKey: true } : { clearWebhookSecret: true }
        ),
      });
      const data = (await res.json()) as { error?: string; config?: AdminPaymentConfigStatus };
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus override kunci.');
      if (data.config) setServerPaymentStatus(data.config);
      notify(
        'ok',
        field === 'apiKey'
          ? 'Override API Key runtime dihapus.'
          : 'Override Webhook Secret runtime dihapus.'
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menghapus override.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleTestNeetPay = async () => {
    if (profile.role !== 'super_admin') {
      notify('err', 'Hanya Super Admin yang bisa menguji koneksi NeetPay.');
      return;
    }
    setTestingPayment(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch('/api/payments/admin/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = (await res.json()) as { ok: boolean; latencyMs?: number; message?: string; error?: string };
      const msg = result.message || result.error || (result.ok ? 'Koneksi berhasil.' : 'Koneksi gagal.');
      notify(result.ok ? 'ok' : 'err', msg);

      await adminSavePaymentConfiguration(profile, {
        id: 'neetpay',
        provider: 'neetpay',
        baseUrl: paymentForm.baseUrl.trim(),
        merchantName: paymentForm.merchantName.trim() || 'NgeeVibe',
        enabled: paymentForm.enabled,
        qrExpiryMinutes: Math.min(1440, Math.max(5, Number(paymentForm.qrExpiryMinutes) || 30)),
        defaultMode: 'qris',
        lastTestStatus: result.ok ? 'ok' : 'error',
        lastTestMessage: msg.slice(0, 300),
      });
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menguji koneksi NeetPay.');
    } finally {
      setTestingPayment(false);
    }
  };

  const handleCopyWebhookUrl = async () => {
    const url =
      serverPaymentStatus?.webhookUrl ||
      `${window.location.origin}/api/payments/webhook/neetpay`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 2000);
      notify('ok', 'Webhook URL disalin.');
    } catch {
      notify('err', 'Tidak dapat menyalin URL otomatis.');
    }
  };

  const handleSaveCreditPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.role !== 'super_admin') {
      notify('err', 'Hanya Super Admin yang bisa mengubah paket top-up.');
      return;
    }
    const rawName = pkgForm.name.trim();
    if (!rawName) return;
    const rawId =
      pkgForm.id.trim() ||
      rawName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) ||
      `paket-${Date.now()}`;
    setSavingPkg(true);
    try {
      await adminSaveCreditPackage(profile, {
        id: rawId,
        name: rawName,
        description: pkgForm.description.trim(),
        credits: Math.max(1, Number(pkgForm.credits) || 100),
        bonusCredits: Math.max(0, Number(pkgForm.bonusCredits) || 0),
        priceIdr: Math.max(1000, Number(pkgForm.priceIdr) || 10000),
        sortOrder: Math.max(0, Number(pkgForm.sortOrder) || 0),
        popular: pkgForm.popular,
        active: pkgForm.active,
      });
      notify('ok', `Paket top-up ${rawName} disimpan.`);
      setPkgForm({
        id: '',
        name: '',
        description: '',
        credits: '200',
        bonusCredits: '0',
        priceIdr: '25000',
        sortOrder: String(creditPackages.length + 1),
        popular: false,
        active: true,
      });
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan paket top-up.');
    } finally {
      setSavingPkg(false);
    }
  };

  const handleSeedDefaultPackages = async () => {
    if (profile.role !== 'super_admin') return;
    setSavingPkg(true);
    try {
      await adminSeedDefaultCreditPackages(profile);
      notify('ok', '3 paket top-up default berhasil ditambahkan.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menambahkan paket default.');
    } finally {
      setSavingPkg(false);
    }
  };

  const handleDeletePackage = async (pkg: CreditPackage) => {
    if (profile.role !== 'super_admin') return;
    try {
      await adminDeleteCreditPackage(profile, pkg.id);
      notify('ok', `Paket ${pkg.name} dihapus.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menghapus paket.');
    }
  };

  const handleFulfillOrder = async (order: PaymentOrder) => {
    setFulfillingOrderId(order.id);
    try {
      const res = await adminFulfillPaymentOrder(profile, order);
      if (res.alreadyFulfilled) {
        notify('ok', `Order ${order.id} sudah diproses sebelumnya.`);
      } else {
        notify(
          'ok',
          order.orderType === 'subscription'
            ? `Order lunas! Paket ${order.targetName} diaktifkan untuk ${order.userName}.`
            : `Order lunas! +${order.creditsToGrant} kredit ditambahkan ke ${order.userName}.`
        );
      }
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memproses konfirmasi pembayaran.');
    } finally {
      setFulfillingOrderId(null);
    }
  };

  const handleSyncVerifiedPaidOrders = async () => {
    setSyncingPaidOrders(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch('/api/payments/admin/verified', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || 'Gagal memeriksa daftar lunas NeetPay.');
      }
      const data = (await res.json()) as { paidOrders?: Array<{ orderId: string }> };
      const paidSet = new Set((data.paidOrders || []).map((o) => o.orderId));
      setVerifiedPaidIds(paidSet);

      const toFulfill = paymentOrders.filter((o) => !o.fulfilled && paidSet.has(o.id));
      if (toFulfill.length === 0) {
        notify('ok', 'Tidak ada order tertunda yang baru terverifikasi lunas di NeetPay.');
        return;
      }
      let fulfilledCount = 0;
      for (const order of toFulfill) {
        const r = await adminFulfillPaymentOrder(profile, order);
        if (!r.alreadyFulfilled) fulfilledCount += 1;
      }
      notify('ok', `${fulfilledCount} pembayaran terverifikasi NeetPay berhasil diaktifkan.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyinkronkan pembayaran lunas.');
    } finally {
      setSyncingPaidOrders(false);
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'users', label: 'Pengguna', icon: Users },
    { id: 'roles', label: 'Peran & Izin', icon: ShieldCheck },
    { id: 'ai_engine', label: 'Mesin & Model AI', icon: Cpu },
    { id: 'api_config', label: 'Konfigurasi API', icon: KeyRound },
    { id: 'credits', label: 'Buku Besar Kredit', icon: Coins },
    { id: 'plans', label: 'Paket & Harga', icon: CreditCard },
    { id: 'payments', label: 'Pembayaran QRIS', icon: QrCode },
    { id: 'analytics', label: 'Analitik AI', icon: BarChart3 },
    { id: 'projects', label: 'Monitoring Proyek', icon: FolderKanban },
    { id: 'logs', label: 'Log Aktivitas', icon: ScrollText },
    { id: 'settings', label: 'Pengaturan Sistem', icon: Settings },
    { id: 'asset_library', label: '3D Asset Library', icon: Box },
  ];

  // Hard guard for non-admin accounts
  if (profile.role !== 'super_admin' && profile.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafb] dark:bg-[#0b0d11] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Akses dibatasi</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Hak akses Super Admin atau Admin diperlukan untuk membuka panel kontrol ini.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white cursor-pointer"
          >
            Kembali ke NgeeVibe
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafb] dark:bg-[#0b0d11] text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b]">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="text-base font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NgeeVibe Admin
          </button>
          <span className="text-[11px] font-mono text-slate-500 uppercase">
            {profile.role === 'super_admin' ? 'Root' : 'Admin'}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                section === id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={onOpenUserDashboard}
            className="w-full px-3 py-2 text-left text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            Beralih ke Dasbor Pengguna
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="w-full px-3 py-2 text-left text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg cursor-pointer"
          >
            Buka NgeeVibe Studio
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-base font-semibold text-slate-950 dark:text-white truncate">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {gatewayStatus && (
              <span className="hidden sm:inline text-xs font-mono text-slate-500 dark:text-slate-400">
                BankAI: {gatewayStatus.bankaiKeyConfigured ? 'Aktif' : 'Belum diisi'} · Gemini:{' '}
                {gatewayStatus.geminiKeyConfigured ? 'Aktif' : 'Belum diisi'}
                {profile.role === 'super_admin' && (
                  <>
                    {' '}
                    · NeetPay:{' '}
                    <span
                      className={
                        serverPaymentStatus?.apiKeyConfigured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {serverPaymentStatus?.apiKeyConfigured ? 'Aktif' : 'Belum diisi'}
                    </span>
                  </>
                )}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat ulang</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="lg:hidden flex overflow-x-auto gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b]">
          {navItems.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                section === id ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {notice && (
          <div
            className={`mx-6 mt-4 px-4 py-2.5 rounded-lg border text-xs flex items-center gap-2 ${
              notice.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
            }`}
          >
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  { label: 'Total pengguna', value: stats.totalUsers, sub: `${stats.activeUsers} aktif` },
                  { label: 'Total proyek', value: stats.totalProjects, sub: 'Tersinkronisasi di database' },
                  { label: 'Permintaan AI', value: stats.totalRequests, sub: `${stats.requestsToday} hari ini` },
                  { label: 'Token digunakan', value: stats.totalTokens.toLocaleString('id-ID'), sub: `${stats.creditsDistributed.toLocaleString('id-ID')} kredit dibagikan` },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{card.label}</p>
                    <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-white">
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold">Aktivitas AI harian (7 hari)</h2>
                    <span className="text-xs text-slate-500">Data langsung dari database</span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailyUsageSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                        <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                        <Tooltip />
                        <Bar dataKey="tokens" name="Token" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
                  <h2 className="text-sm font-semibold mb-4">Model paling populer</h2>
                  {modelPopularity.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center">
                      Belum ada permintaan AI yang tercatat.
                    </div>
                  ) : (
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={modelPopularity}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={45}
                            outerRadius={75}
                            paddingAngle={3}
                          >
                            {modelPopularity.map((entry, idx) => (
                              <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* USERS */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative max-w-sm w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Cari pengguna berdasarkan nama, email, atau peran..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                  />
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredUsers.length} akun
                </span>
              </div>

              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">Pengguna</th>
                        <th className="text-left px-4 py-3 font-medium">Peran</th>
                        <th className="text-left px-4 py-3 font-medium">Paket</th>
                        <th className="text-left px-4 py-3 font-medium">Status</th>
                        <th className="text-right px-4 py-3 font-medium">Kredit</th>
                        <th className="text-right px-4 py-3 font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {u.displayName}
                            </div>
                            <div className="text-slate-500 font-mono">{u.email || u.uid}</div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                void handleUpdateUserField(u.uid, { role: e.target.value as UserRole })
                              }
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                            >
                              <option value="free">Gratis</option>
                              <option value="pro">Pro</option>
                              <option value="premium">Premium</option>
                              <option value="admin">Admin</option>
                              <option value="super_admin">Super Admin</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={u.planId}
                              onChange={(e) =>
                                void handleUpdateUserField(u.uid, { planId: e.target.value })
                              }
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                            >
                              {plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={u.status}
                              onChange={(e) =>
                                void handleUpdateUserField(u.uid, { status: e.target.value as UserStatus })
                              }
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                            >
                              <option value="active">Aktif</option>
                              <option value="inactive">Nonaktif</option>
                              <option value="suspended">Ditangguhkan</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                            {u.balance.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCreditModalUser(u);
                                setCreditDelta('100');
                              }}
                              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              Atur kredit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ROLES */}
          {section === 'roles' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {roles.map((r) => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{r.name}</h3>
                    <span className="text-[11px] font-mono text-slate-500">{r.id}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{r.description}</p>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    {r.permissions.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AI ENGINE & MODELS */}
          {section === 'ai_engine' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Kelola perutean multi-model aktif secara dinamis tanpa mengubah kode sumber.
                </div>
                <button
                  type="button"
                  onClick={handleDiscoverBankAiModels}
                  disabled={discovering}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{discovering ? 'Mencari...' : 'Deteksi model BankAI'}</span>
                </button>
              </div>

              {/* Add / Edit Model Form */}
              <form
                onSubmit={handleSaveModel}
                className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Plus className="w-4 h-4" />
                  <span>Tambah atau perbarui model AI</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <select
                    value={newModelForm.providerId}
                    onChange={(e) => setNewModelForm((p) => ({ ...p, providerId: e.target.value }))}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  >
                    <option value="bankai">BankAI Gateway</option>
                    <option value="gemini">Google Gemini</option>
                  </select>
                  <input
                    required
                    placeholder="ID Model (mis. auto)"
                    value={newModelForm.modelId}
                    onChange={(e) => setNewModelForm((p) => ({ ...p, modelId: e.target.value }))}
                    className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    required
                    placeholder="Nama tampilan"
                    value={newModelForm.displayName}
                    onChange={(e) => setNewModelForm((p) => ({ ...p, displayName: e.target.value }))}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                  <select
                    value={newModelForm.minTier}
                    onChange={(e) => setNewModelForm((p) => ({ ...p, minTier: e.target.value as PlanTier }))}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  >
                    <option value="free">Min paket: Gratis</option>
                    <option value="pro">Min paket: Pro</option>
                    <option value="premium">Min paket: Premium</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Kredit per permintaan"
                    value={newModelForm.creditCostPerRequest}
                    onChange={(e) =>
                      setNewModelForm((p) => ({ ...p, creditCostPerRequest: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Kredit / 1rb token"
                    value={newModelForm.creditPer1kTokens}
                    onChange={(e) =>
                      setNewModelForm((p) => ({ ...p, creditPer1kTokens: e.target.value }))
                    }
                    className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    placeholder="Deskripsi"
                    value={newModelForm.description}
                    onChange={(e) => setNewModelForm((p) => ({ ...p, description: e.target.value }))}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent sm:col-span-2"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newModelForm.enabled}
                        onChange={(e) => setNewModelForm((p) => ({ ...p, enabled: e.target.checked }))}
                      />
                      <span>Aktif</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newModelForm.isDefault}
                        onChange={(e) => setNewModelForm((p) => ({ ...p, isDefault: e.target.checked }))}
                      />
                      <span>Jadikan bawaan</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                  >
                    Simpan model
                  </button>
                </div>
              </form>

              {/* Model List */}
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">Model</th>
                        <th className="text-left px-4 py-3 font-medium">Penyedia</th>
                        <th className="text-left px-4 py-3 font-medium">Paket</th>
                        <th className="text-right px-4 py-3 font-medium">Tarif Kredit</th>
                        <th className="text-left px-4 py-3 font-medium">Status</th>
                        <th className="text-right px-4 py-3 font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {models.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {m.displayName}{' '}
                              {m.isDefault && (
                                <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                  · Bawaan
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-slate-500">{m.modelId}</div>
                          </td>
                          <td className="px-4 py-3 font-mono">{m.providerId}</td>
                          <td className="px-4 py-3 uppercase">{m.minTier}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {m.creditCostPerRequest} + {m.creditPer1kTokens}/1rb
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                void adminSaveAiModel(profile, { ...m, enabled: !m.enabled }).then(() => {
                                  notify('ok', `${m.displayName} ${!m.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
                                  onCatalogUpdated();
                                  return loadAll();
                                })
                              }
                              className={`text-xs font-medium cursor-pointer ${
                                m.enabled ? 'text-emerald-600' : 'text-slate-400'
                              }`}
                            >
                              {m.enabled ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                            {!m.isDefault && (
                              <button
                                type="button"
                                onClick={() =>
                                  void adminSaveAiModel(profile, { ...m, isDefault: true, enabled: true }).then(() => {
                                    notify('ok', `${m.displayName} sekarang menjadi bawaan.`);
                                    onCatalogUpdated();
                                    return loadAll();
                                  })
                                }
                                className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                Jadikan bawaan
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={testingModelKey === `${m.providerId}:${m.modelId}`}
                              onClick={() => void handleTestConnection(m.providerId, m.modelId)}
                              className="text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                            >
                              {testingModelKey === `${m.providerId}:${m.modelId}` ? 'Menguji...' : 'Uji'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void adminDeleteAiModel(profile, m.id).then(() => {
                                  notify('ok', `${m.displayName} dihapus.`);
                                  onCatalogUpdated();
                                  return loadAll();
                                })
                              }
                              className="text-red-500 hover:text-red-700 cursor-pointer align-middle"
                              aria-label={`Hapus ${m.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* API CONFIG */}
          {section === 'api_config' && (
            <div className="max-w-2xl space-y-5">
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  Penyimpanan kunci rahasia (Server-Side Secrets)
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Demi keamanan, seluruh API key hanya disimpan di environment server melalui{' '}
                  <strong>Settings &gt; Secrets</strong> (tidak pernah dimasukkan atau disimpan di
                  browser maupun database). Tambahkan variabel berikut sesuai kebutuhan:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 font-mono text-[11px]">
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f131b]">
                    <span>BANKAI_API_KEY</span>
                    <span className={gatewayStatus?.bankaiKeyConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {gatewayStatus?.bankaiKeyConfigured ? 'Terpasang' : 'Belum diisi'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f131b]">
                    <span>GEMINI_API_KEY</span>
                    <span className={gatewayStatus?.geminiKeyConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {gatewayStatus?.geminiKeyConfigured ? 'Terpasang' : 'Belum diisi'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f131b]">
                    <span>TRIPO_API_KEY</span>
                    <span className={gatewayStatus?.tripoKeyConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {gatewayStatus?.tripoKeyConfigured ? 'Terpasang' : 'Procedural'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f131b]">
                    <span>ELEVENLABS_API_KEY</span>
                    <span className={gatewayStatus?.elevenLabsKeyConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {gatewayStatus?.elevenLabsKeyConfigured ? 'Terpasang' : 'Procedural'}
                    </span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSaveApiSettings}
                className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <h2 className="text-sm font-semibold">Konfigurasi gateway BankAI</h2>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Base URL (HTTPS)</label>
                  <input
                    required
                    value={apiForm.baseUrl}
                    onChange={(e) => setApiForm((p) => ({ ...p, baseUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">ID model bawaan</label>
                    <input
                      value={apiForm.defaultModelId}
                      onChange={(e) => setApiForm((p) => ({ ...p, defaultModelId: e.target.value }))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Percobaan ulang</label>
                    <input
                      type="number"
                      min="0"
                      max="5"
                      value={apiForm.retryAttempts}
                      onChange={(e) =>
                        setApiForm((p) => ({ ...p, retryAttempts: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Batas waktu (ms)</label>
                    <input
                      type="number"
                      min="5000"
                      max="120000"
                      value={apiForm.timeoutMs}
                      onChange={(e) =>
                        setApiForm((p) => ({ ...p, timeoutMs: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={apiForm.streamingEnabled}
                    onChange={(e) =>
                      setApiForm((p) => ({ ...p, streamingEnabled: e.target.checked }))
                    }
                  />
                  <span>Aktifkan respons streaming SSE</span>
                </label>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
                  >
                    Simpan konfigurasi
                  </button>
                  <button
                    type="button"
                    disabled={testingModelKey === `bankai:${apiForm.defaultModelId}`}
                    onClick={() => void handleTestConnection('bankai', apiForm.defaultModelId)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {testingModelKey === `bankai:${apiForm.defaultModelId}`
                      ? 'Menguji...'
                      : 'Uji koneksi BankAI'}
                  </button>
                </div>

                {apiConfigs[0]?.lastTestMessage && (
                  <p className="text-xs font-mono text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                    Uji terakhir ({apiConfigs[0].lastTestStatus}): {apiConfigs[0].lastTestMessage}
                  </p>
                )}
              </form>

              {/* Direct NeetPay QRIS API Key Card */}
              <form
                onSubmit={handleSavePaymentConfig}
                className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>API Key NeetPay QRIS</span>
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Masukkan API Key NeetPay langsung di sini untuk mengaktifkan pembayaran QRIS langganan &amp; top-up kredit.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('payments')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Kelola paket &amp; pesanan →
                  </button>
                </div>

                <div className="flex flex-wrap gap-4 font-mono text-[11px]">
                  <span
                    className={
                      serverPaymentStatus?.apiKeyConfigured
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    NEETPAY_API_KEY:{' '}
                    {serverPaymentStatus?.apiKeyConfigured
                      ? `Terpasang (${serverPaymentStatus.apiKeyMasked} · ${serverPaymentStatus.apiKeySource})`
                      : 'Belum diisi'}
                  </span>
                  <span
                    className={
                      serverPaymentStatus?.webhookSecretConfigured
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500'
                    }
                  >
                    NEETPAY_WEBHOOK_SECRET:{' '}
                    {serverPaymentStatus?.webhookSecretConfigured
                      ? `Terpasang (${serverPaymentStatus.webhookSecretMasked})`
                      : 'Opsional'}
                  </span>
                </div>

                {profile.role === 'super_admin' ? (
                  <>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Base URL NeetPay (HTTPS)</label>
                      <input
                        required
                        value={paymentForm.baseUrl}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, baseUrl: e.target.value }))}
                        placeholder="https://api.neetpay.web.id"
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-500">API Key NeetPay</label>
                        {serverPaymentStatus?.apiKeySource === 'runtime' && (
                          <button
                            type="button"
                            onClick={() => void handleClearNeetPaySecret('apiKey')}
                            className="text-[11px] text-red-500 hover:underline cursor-pointer"
                          >
                            Reset override
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showApiKeyInput ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={paymentForm.apiKey}
                          onChange={(e) => setPaymentForm((p) => ({ ...p, apiKey: e.target.value }))}
                          placeholder={
                            serverPaymentStatus?.apiKeyConfigured
                              ? `Tersimpan (${serverPaymentStatus.apiKeyMasked}) — isi untuk mengganti`
                              : 'Masukkan API Key NeetPay (mis. np_live_...)'
                          }
                          className="w-full pl-3 pr-9 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKeyInput((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showApiKeyInput ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                        >
                          {showApiKeyInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-500">Webhook Secret NeetPay (opsional)</label>
                        {serverPaymentStatus?.webhookSecretSource === 'runtime' && (
                          <button
                            type="button"
                            onClick={() => void handleClearNeetPaySecret('webhookSecret')}
                            className="text-[11px] text-red-500 hover:underline cursor-pointer"
                          >
                            Reset override
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showWebhookInput ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={paymentForm.webhookSecret}
                          onChange={(e) => setPaymentForm((p) => ({ ...p, webhookSecret: e.target.value }))}
                          placeholder={
                            serverPaymentStatus?.webhookSecretConfigured
                              ? `Tersimpan (${serverPaymentStatus.webhookSecretMasked}) — isi untuk mengganti`
                              : 'Masukkan Webhook Secret NeetPay'
                          }
                          className="w-full pl-3 pr-9 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowWebhookInput((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showWebhookInput ? 'Sembunyikan Webhook Secret' : 'Tampilkan Webhook Secret'}
                        >
                          {showWebhookInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={savingPayment}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                      >
                        {savingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Simpan API Key NeetPay</span>
                      </button>
                      <button
                        type="button"
                        disabled={testingPayment}
                        onClick={() => void handleTestNeetPay()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {testingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Uji koneksi NeetPay</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Kunci disimpan aman di memori server dan langsung aktif tanpa restart. Untuk tetap tersimpan setelah server dimulai ulang, tambahkan juga di <strong>Settings &gt; Secrets</strong>.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Hanya Super Admin yang dapat mengubah API Key NeetPay.
                  </p>
                )}
              </form>
            </div>
          )}

          {/* CREDITS LEDGER */}
          {section === 'credits' && (
            <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-semibold">
                <span>Buku besar kredit platform</span>
                <span className="text-xs font-mono font-normal text-slate-500 tabular-nums">
                  {stats.totalCreditsHeld.toFixed(1)} dipegang pengguna
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-medium">ID Pengguna</th>
                      <th className="text-left px-4 py-2.5 font-medium">Jenis</th>
                      <th className="text-left px-4 py-2.5 font-medium">Catatan</th>
                      <th className="text-right px-4 py-2.5 font-medium">Jumlah</th>
                      <th className="text-right px-4 py-2.5 font-medium">Saldo</th>
                      <th className="text-right px-4 py-2.5 font-medium">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {transactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          Belum ada transaksi tercatat.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{tx.userId.slice(0, 12)}...</td>
                          <td className="px-4 py-2.5 font-mono uppercase">{tx.type}</td>
                          <td className="px-4 py-2.5">{tx.note}</td>
                          <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${tx.amount >= 0 ? 'text-emerald-600' : ''}`}>
                            {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{tx.balanceAfter.toFixed(2)}</td>
                          <td className="px-4 py-2.5 text-right text-slate-500">{formatRelativeTime(tx.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PLANS */}
          {section === 'plans' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {plans.map((p) => {
                const displayPrice = getPlanPriceIdr(p);
                return (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-base">{p.name}</h3>
                      <span className="text-xs font-mono text-slate-500">{p.id}</span>
                    </div>
                    <p className="text-sm font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {formatRupiah(displayPrice)} / bln
                    </p>
                    <label className="block text-xs text-slate-500">
                      Harga (Rupiah / bulan)
                      <input
                        type="number"
                        step="1000"
                        defaultValue={displayPrice}
                        onBlur={(e) =>
                          void adminSavePlan(profile, {
                            ...p,
                            priceMonthlyUsd: Math.max(0, Number(e.target.value) || 0),
                          }).then(() => {
                            notify('ok', `Harga paket ${p.name} diperbarui.`);
                            onCatalogUpdated();
                            return loadAll();
                          })
                        }
                        className="mt-1 w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                      />
                    </label>
                    <label className="block text-xs text-slate-500">
                      Kredit bulanan
                      <input
                        type="number"
                        defaultValue={p.monthlyCredits}
                        onBlur={(e) =>
                          void adminSavePlan(profile, {
                            ...p,
                            monthlyCredits: Math.max(0, Number(e.target.value) || 0),
                          }).then(() => {
                            notify('ok', `Kredit paket ${p.name} diperbarui.`);
                            onCatalogUpdated();
                            return loadAll();
                          })
                        }
                        className="mt-1 w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                      />
                    </label>
                    <label className="block text-xs text-slate-500">
                      Maksimal proyek
                      <input
                        type="number"
                        defaultValue={p.maxProjects}
                        onBlur={(e) =>
                          void adminSavePlan(profile, {
                            ...p,
                            maxProjects: Math.max(1, Number(e.target.value) || 1),
                          }).then(() => {
                            notify('ok', `Batas proyek paket ${p.name} diperbarui.`);
                            onCatalogUpdated();
                            return loadAll();
                          })
                        }
                        className="mt-1 w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {/* PAYMENTS / QRIS */}
          {section === 'payments' && (
            <div className="space-y-6">
              {/* 1. NeetPay API Configuration */}
              <form
                onSubmit={handleSavePaymentConfig}
                className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Konfigurasi API NeetPay QRIS</span>
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Kunci rahasia disimpan di memori server selama berjalan &amp; tidak pernah dikirim ulang ke peramban. Untuk persistensi permanen, tambahkan{' '}
                      <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">NEETPAY_API_KEY</code>{' '}
                      dan{' '}
                      <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">NEETPAY_WEBHOOK_SECRET</code>{' '}
                      di <strong>Settings &gt; Secrets</strong>.
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 text-[11px] font-mono">
                    <span
                      className={
                        serverPaymentStatus?.apiKeyConfigured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      API Key:{' '}
                      {serverPaymentStatus?.apiKeyConfigured
                        ? `${serverPaymentStatus.apiKeyMasked} (${serverPaymentStatus.apiKeySource})`
                        : 'Belum terpasang'}
                    </span>
                    <span
                      className={
                        serverPaymentStatus?.webhookSecretConfigured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500'
                      }
                    >
                      Webhook Secret:{' '}
                      {serverPaymentStatus?.webhookSecretConfigured
                        ? `${serverPaymentStatus.webhookSecretMasked} (${serverPaymentStatus.webhookSecretSource})`
                        : 'Belum terpasang'}
                    </span>
                  </div>
                </div>

                {profile.role !== 'super_admin' && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                    Hanya akun Super Admin yang dapat mengubah API Key NeetPay dan paket top-up. Anda tetap bisa memverifikasi pesanan QRIS di bawah.
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Base URL NeetPay (HTTPS)</label>
                    <input
                      required
                      disabled={profile.role !== 'super_admin'}
                      value={paymentForm.baseUrl}
                      onChange={(e) => setPaymentForm((p) => ({ ...p, baseUrl: e.target.value }))}
                      placeholder="https://api.neetpay.web.id"
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Nama Merchant</label>
                    <input
                      required
                      disabled={profile.role !== 'super_admin'}
                      value={paymentForm.merchantName}
                      onChange={(e) => setPaymentForm((p) => ({ ...p, merchantName: e.target.value }))}
                      placeholder="NgeeVibe"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Kedaluwarsa QRIS (menit)</label>
                    <input
                      type="number"
                      min="5"
                      max="1440"
                      disabled={profile.role !== 'super_admin'}
                      value={paymentForm.qrExpiryMinutes}
                      onChange={(e) =>
                        setPaymentForm((p) => ({ ...p, qrExpiryMinutes: Number(e.target.value) }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent disabled:opacity-60"
                    />
                  </div>
                </div>

                {profile.role === 'super_admin' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-500">API Key NeetPay (kosongkan jika tidak diubah)</label>
                        {serverPaymentStatus?.apiKeySource === 'runtime' && (
                          <button
                            type="button"
                            onClick={() => void handleClearNeetPaySecret('apiKey')}
                            className="text-[11px] text-red-500 hover:underline cursor-pointer"
                          >
                            Reset override
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showApiKeyInput ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={paymentForm.apiKey}
                          onChange={(e) => setPaymentForm((p) => ({ ...p, apiKey: e.target.value }))}
                          placeholder={
                            serverPaymentStatus?.apiKeyConfigured
                              ? `Tersimpan (${serverPaymentStatus.apiKeyMasked})`
                              : 'np_live_...'
                          }
                          className="w-full pl-3 pr-9 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKeyInput((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showApiKeyInput ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                        >
                          {showApiKeyInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs text-slate-500">Webhook Secret (kosongkan jika tidak diubah)</label>
                        {serverPaymentStatus?.webhookSecretSource === 'runtime' && (
                          <button
                            type="button"
                            onClick={() => void handleClearNeetPaySecret('webhookSecret')}
                            className="text-[11px] text-red-500 hover:underline cursor-pointer"
                          >
                            Reset override
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showWebhookInput ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={paymentForm.webhookSecret}
                          onChange={(e) => setPaymentForm((p) => ({ ...p, webhookSecret: e.target.value }))}
                          placeholder={
                            serverPaymentStatus?.webhookSecretConfigured
                              ? `Tersimpan (${serverPaymentStatus.webhookSecretMasked})`
                              : 'Masukkan webhook secret NeetPay'
                          }
                          className="w-full pl-3 pr-9 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowWebhookInput((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showWebhookInput ? 'Sembunyikan Webhook Secret' : 'Tampilkan Webhook Secret'}
                        >
                          {showWebhookInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-slate-500 mb-1">URL Webhook NeetPay (salin ke dashboard NeetPay)</div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                        {serverPaymentStatus?.webhookUrl || `${window.location.origin}/api/payments/webhook/neetpay`}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyWebhookUrl()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedWebhook ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={profile.role !== 'super_admin'}
                      checked={paymentForm.enabled}
                      onChange={(e) => setPaymentForm((p) => ({ ...p, enabled: e.target.checked }))}
                    />
                    <span>Aktifkan pembayaran QRIS untuk pengguna</span>
                  </label>

                  {profile.role === 'super_admin' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={testingPayment}
                        onClick={() => void handleTestNeetPay()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {testingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Uji Koneksi NeetPay</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingPayment}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                      >
                        {savingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Simpan Pengaturan</span>
                      </button>
                    </div>
                  )}
                </div>

                {paymentConfig?.lastTestMessage && (
                  <p className="text-xs font-mono text-slate-500">
                    Uji terakhir ({paymentConfig.lastTestStatus}): {paymentConfig.lastTestMessage}
                  </p>
                )}
              </form>

              {/* 2. Credit Top-Up Packages CRUD */}
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">Kelola Paket Top-Up Kredit</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Atur paket kredit yang bisa dibeli pengguna via QRIS.
                    </p>
                  </div>
                  {profile.role === 'super_admin' && creditPackages.length === 0 && (
                    <button
                      type="button"
                      disabled={savingPkg}
                      onClick={() => void handleSeedDefaultPackages()}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer disabled:opacity-50"
                    >
                      Isi 3 Paket Default
                    </button>
                  )}
                </div>

                {profile.role === 'super_admin' && (
                  <form
                    onSubmit={handleSaveCreditPackage}
                    className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <input
                        placeholder="ID paket (opsional, mis. hemat)"
                        value={pkgForm.id}
                        onChange={(e) => setPkgForm((p) => ({ ...p, id: e.target.value }))}
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        required
                        placeholder="Nama paket (mis. Paket Hemat)"
                        value={pkgForm.name}
                        onChange={(e) => setPkgForm((p) => ({ ...p, name: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        type="number"
                        required
                        min="1"
                        placeholder="Kredit utama"
                        value={pkgForm.credits}
                        onChange={(e) => setPkgForm((p) => ({ ...p, credits: e.target.value }))}
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Bonus kredit"
                        value={pkgForm.bonusCredits}
                        onChange={(e) => setPkgForm((p) => ({ ...p, bonusCredits: e.target.value }))}
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        type="number"
                        required
                        min="1000"
                        step="500"
                        placeholder="Harga (Rp)"
                        value={pkgForm.priceIdr}
                        onChange={(e) => setPkgForm((p) => ({ ...p, priceIdr: e.target.value }))}
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Urutan tampil"
                        value={pkgForm.sortOrder}
                        onChange={(e) => setPkgForm((p) => ({ ...p, sortOrder: e.target.value }))}
                        className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d]"
                      />
                      <input
                        placeholder="Deskripsi singkat"
                        value={pkgForm.description}
                        onChange={(e) => setPkgForm((p) => ({ ...p, description: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d] sm:col-span-2"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pkgForm.popular}
                            onChange={(e) => setPkgForm((p) => ({ ...p, popular: e.target.checked }))}
                          />
                          <span>Tandai terpopuler</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pkgForm.active}
                            onChange={(e) => setPkgForm((p) => ({ ...p, active: e.target.checked }))}
                          />
                          <span>Aktif</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingPkg}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                      >
                        {pkgForm.id ? 'Perbarui Paket' : 'Tambah Paket'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">Paket</th>
                        <th className="text-right px-4 py-3 font-medium">Kredit</th>
                        <th className="text-right px-4 py-3 font-medium">Harga</th>
                        <th className="text-left px-4 py-3 font-medium">Status</th>
                        {profile.role === 'super_admin' && (
                          <th className="text-right px-4 py-3 font-medium">Aksi</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {creditPackages.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                            Belum ada paket top-up tersimpan. Klik &ldquo;Isi 3 Paket Default&rdquo; atau tambahkan manual.
                          </td>
                        </tr>
                      ) : (
                        creditPackages.map((pkg) => (
                          <tr key={pkg.id}>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {pkg.name}
                                {pkg.popular && (
                                  <span className="ml-2 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                    · Populer
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 font-mono text-[11px]">{pkg.id}</div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {pkg.credits.toLocaleString('id-ID')}
                              {pkg.bonusCredits > 0 ? ` + ${pkg.bonusCredits.toLocaleString('id-ID')}` : ''} kr
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                              {formatRupiah(pkg.priceIdr)}
                            </td>
                            <td className="px-4 py-3">
                              <span className={pkg.active ? 'text-emerald-600' : 'text-slate-400'}>
                                {pkg.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            {profile.role === 'super_admin' && (
                              <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPkgForm({
                                      id: pkg.id,
                                      name: pkg.name,
                                      description: pkg.description || '',
                                      credits: String(pkg.credits),
                                      bonusCredits: String(pkg.bonusCredits),
                                      priceIdr: String(pkg.priceIdr),
                                      sortOrder: String(pkg.sortOrder),
                                      popular: pkg.popular,
                                      active: pkg.active,
                                    })
                                  }
                                  className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePackage(pkg)}
                                  className="text-red-500 hover:text-red-700 cursor-pointer align-middle"
                                  aria-label={`Hapus ${pkg.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. QRIS Payment Orders */}
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">Pesanan Pembayaran QRIS</h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {paymentOrders.length} total pesanan ·{' '}
                      {paymentOrders.filter((o) => !o.fulfilled && o.status === 'pending').length} menunggu
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingPaidOrders}
                    onClick={() => void handleSyncVerifiedPaidOrders()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingPaidOrders ? 'animate-spin' : ''}`} />
                    <span>Sinkronkan Semua Lunas NeetPay</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">Order ID</th>
                        <th className="text-left px-4 py-3 font-medium">Pengguna</th>
                        <th className="text-left px-4 py-3 font-medium">Item</th>
                        <th className="text-right px-4 py-3 font-medium">Nominal</th>
                        <th className="text-right px-4 py-3 font-medium">Kredit</th>
                        <th className="text-left px-4 py-3 font-medium">Status</th>
                        <th className="text-right px-4 py-3 font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {paymentOrders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                            Belum ada transaksi QRIS tercatat.
                          </td>
                        </tr>
                      ) : (
                        paymentOrders.map((o) => {
                          const verified = verifiedPaidIds.has(o.id);
                          return (
                            <tr key={o.id}>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                {o.id}
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-medium text-slate-900 dark:text-white">{o.userName}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {o.userId.slice(0, 10)}...
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-medium">{o.targetName}</div>
                                <div className="text-[11px] text-slate-500">
                                  {o.orderType === 'subscription' ? 'Langganan' : 'Top-Up Kredit'}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                                {formatRupiah(o.amountIdr)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">
                                +{o.creditsToGrant.toLocaleString('id-ID')}
                              </td>
                              <td className="px-4 py-3">
                                {o.fulfilled || o.status === 'paid' ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    Lunas{o.fulfilled ? ' & Aktif' : ''}
                                  </span>
                                ) : verified ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Terverifikasi NeetPay
                                  </span>
                                ) : o.status === 'expired' ? (
                                  <span className="text-slate-400">Kedaluwarsa</span>
                                ) : o.status === 'failed' ? (
                                  <span className="text-red-500">Gagal</span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400">Menunggu</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                                {!o.fulfilled && o.status !== 'failed' && (
                                  <button
                                    type="button"
                                    disabled={fulfillingOrderId === o.id}
                                    onClick={() => void handleFulfillOrder(o)}
                                    className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    {fulfillingOrderId === o.id
                                      ? 'Memproses...'
                                      : 'Konfirmasi Lunas'}
                                  </button>
                                )}
                                {!o.fulfilled && o.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void adminUpdatePaymentOrderStatus(profile, o.id, 'expired').then(() => {
                                        notify('ok', `Order ${o.id} ditandai kedaluwarsa.`);
                                        return loadAll();
                                      })
                                    }
                                    className="text-slate-500 hover:text-red-500 hover:underline cursor-pointer"
                                  >
                                    Kedaluwarsa
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ANALYTICS */}
          {section === 'analytics' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Permintaan AI harian</span>
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyUsageSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="requests" name="Permintaan" fill="#0f766e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                  Log gateway AI terbaru
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-medium">Penyedia</th>
                        <th className="text-left px-4 py-2.5 font-medium">Model</th>
                        <th className="text-left px-4 py-2.5 font-medium">Status</th>
                        <th className="text-right px-4 py-2.5 font-medium">Token</th>
                        <th className="text-right px-4 py-2.5 font-medium">Kredit</th>
                        <th className="text-right px-4 py-2.5 font-medium">Latensi</th>
                        <th className="text-right px-4 py-2.5 font-medium">Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {usageLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5 font-mono">{l.providerId}</td>
                          <td className="px-4 py-2.5 font-mono">{l.modelId}</td>
                          <td className={`px-4 py-2.5 ${l.status === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
                            {l.status === 'success' ? 'berhasil' : 'gagal'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.totalTokens}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.creditsCharged.toFixed(2)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.latencyMs}ms</td>
                          <td className="px-4 py-2.5 text-right text-slate-500">{formatRelativeTime(l.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PROJECT MONITORING */}
          {section === 'projects' && (
            <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Proyek</th>
                      <th className="text-left px-4 py-3 font-medium">Pemilik</th>
                      <th className="text-left px-4 py-3 font-medium">Model Terakhir</th>
                      <th className="text-left px-4 py-3 font-medium">Publikasi</th>
                      <th className="text-right px-4 py-3 font-medium">File</th>
                      <th className="text-right px-4 py-3 font-medium">Versi</th>
                      <th className="text-right px-4 py-3 font-medium">Diperbarui</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {projects.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                          Belum ada proyek yang tersinkronisasi ke database.
                        </td>
                      </tr>
                    ) : (
                      projects.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{p.name}</td>
                          <td className="px-4 py-3 font-mono text-slate-500">{p.ownerId.slice(0, 12)}...</td>
                          <td className="px-4 py-3 font-mono">{p.lastModelId || '-'}</td>
                          <td className="px-4 py-3 font-mono">
                            {p.publishedSlug ? (
                              <a
                                href={`/sites/${p.publishedSlug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                /sites/{p.publishedSlug}
                              </a>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.fileCount}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{p.versionCount}</td>
                          <td className="px-4 py-3 text-right text-slate-500">{formatRelativeTime(p.updatedAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ACTIVITY LOGS */}
          {section === 'logs' && (
            <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Aktor</th>
                      <th className="text-left px-4 py-3 font-medium">Aksi</th>
                      <th className="text-left px-4 py-3 font-medium">Detail</th>
                      <th className="text-right px-4 py-3 font-medium">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {activityLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                          Belum ada log aktivitas tercatat.
                        </td>
                      </tr>
                    ) : (
                      activityLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {log.actorEmail || log.actorId.slice(0, 12)}
                          </td>
                          <td className="px-4 py-3 font-mono">{log.action}</td>
                          <td className="px-4 py-3">{log.details}</td>
                          <td className="px-4 py-3 text-right text-slate-500">
                            {formatRelativeTime(log.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SYSTEM SETTINGS */}
          {section === 'settings' && (
            <form
              onSubmit={handleSaveSystemSettings}
              className="max-w-xl bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold">Pengaturan sistem global</h2>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nama platform</label>
                <input
                  required
                  value={settingsForm.platformName}
                  onChange={(e) => setSettingsForm((p) => ({ ...p, platformName: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Kredit selamat datang</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.welcomeCredits}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, welcomeCredits: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Batas permintaan / menit</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={settingsForm.rateLimitPerMinute}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, rateLimitPerMinute: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.allowRegistration}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, allowRegistration: e.target.checked }))
                    }
                  />
                  <span>Izinkan pendaftaran pengguna baru</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.maintenanceMode}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, maintenanceMode: e.target.checked }))
                    }
                  />
                  <span>Aktifkan mode pemeliharaan</span>
                </label>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Customer Service (WhatsApp)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Nomor ini ditampilkan pada tombol CS mengambang dan kolom Bantuan di footer beranda.
                  </p>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Nomor WhatsApp CS</label>
                  <input
                    type="tel"
                    placeholder="Contoh: 08212465484 atau 628212465484"
                    value={settingsForm.supportWhatsapp}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, supportWhatsapp: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                  {settingsForm.supportWhatsapp.trim() && (
                    <p className="mt-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      Tampilan publik: {formatWhatsappDisplay(settingsForm.supportWhatsapp)}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Jam operasional CS</label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Senin–Minggu, 09.00–21.00 WIB"
                    value={settingsForm.supportHours}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, supportHours: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
              >
                Simpan pengaturan sistem
              </button>
              {settings && (
                <p className="text-[11px] text-slate-400">
                  Terakhir diperbarui {formatRelativeTime(settings.updatedAt)}
                </p>
              )}
            </form>
          )}

          {/* 3D ASSET LIBRARY */}
          {section === 'asset_library' && (
            <AdminAssetLibraryView
              assets={admin3DAssets}
              profile={profile}
              onRefresh={loadAll}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* Adjust Credits Modal */}
      {creditModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setCreditModalUser(null)}
          />
          <form
            onSubmit={handleAdjustCredits}
            className="relative w-full max-w-sm bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold">Atur saldo kredit</h3>
            <p className="text-xs text-slate-500">
              {creditModalUser.displayName} · Saldo saat ini:{' '}
              <span className="font-mono">{creditModalUser.balance.toFixed(2)}</span>
            </p>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Perubahan (positif untuk menambah, negatif untuk mengurangi)
              </label>
              <input
                type="number"
                step="1"
                required
                value={creditDelta}
                onChange={(e) => setCreditDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Catatan audit</label>
              <input
                type="text"
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
                placeholder="Alasan penyesuaian"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreditModalUser(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
              >
                Terapkan penyesuaian
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
