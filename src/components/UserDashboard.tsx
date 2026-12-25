import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Cpu,
  CreditCard,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquareText,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Activity,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AiModel,
  AiUsageLog,
  BuilderProject,
  CreditBalance,
  CreditPackage,
  CreditTransaction,
  PaymentOrder,
  SubscriptionPlan,
  UserProfile,
} from '../types';
import { canUserAccessModel, formatRupiah, getPlanPriceIdr } from '../types';
import {
  createPendingPaymentOrder,
  fetchCreditPackages,
  fetchCreditTransactions,
  fetchProjectsFromDb,
  fetchUsageLogs,
  fetchUserPaymentOrders,
  safeIdToken,
  updateOwnDisplayName,
} from '../services/saasStore';
import { createId, formatRelativeTime } from '../utils/storage';
import { QrisPaymentModal } from './QrisPaymentModal';

type UserSection = 'overview' | 'projects' | 'models' | 'credits' | 'usage' | 'subscription' | 'settings';

interface UserDashboardProps {
  firebaseUser: User | null;
  profile: UserProfile;
  balance: CreditBalance;
  models: AiModel[];
  plans: SubscriptionPlan[];
  localProjects: BuilderProject[];
  onBackHome: () => void;
  onOpenBuilder: (project?: BuilderProject) => void;
  onOpenPlayground?: () => void;
  onOpenCloudProject: (projectId: string, name: string, description: string, publishedSlug?: string) => void;
  onOpenAdmin?: () => void;
  onSignOut: () => void;
  onProfileUpdated: (displayName: string) => void;
  onAccountRefreshed?: () => void;
}

export function UserDashboard({
  firebaseUser,
  profile,
  balance,
  models,
  plans,
  localProjects,
  onBackHome,
  onOpenBuilder,
  onOpenPlayground,
  onOpenCloudProject,
  onOpenAdmin,
  onSignOut,
  onProfileUpdated,
  onAccountRefreshed,
}: UserDashboardProps) {
  const [section, setSection] = useState<UserSection>('overview');
  const [loading, setLoading] = useState(true);
  const [usageLogs, setUsageLogs] = useState<AiUsageLog[]>([]);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [cloudProjects, setCloudProjects] = useState<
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
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrder[]>([]);
  const [qrisEnabled, setQrisEnabled] = useState<boolean>(false);
  const [creatingOrderKey, setCreatingOrderKey] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState('');
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uLogs, txs, projs, pkgs, orders] = await Promise.all([
        fetchUsageLogs(profile.uid),
        fetchCreditTransactions(profile.uid),
        fetchProjectsFromDb(profile.uid),
        fetchCreditPackages(false),
        fetchUserPaymentOrders(profile.uid),
      ]);
      setUsageLogs(uLogs);
      setTransactions(txs);
      setCloudProjects(projs);
      setPackages(pkgs);
      setPaymentOrders(orders);

      try {
        const res = await fetch('/api/payments/public-status');
        if (res.ok) {
          const st = (await res.json()) as { qrisEnabled?: boolean };
          setQrisEnabled(Boolean(st.qrisEnabled));
        }
      } catch {
        // Ignore status probe errors
      }
    } catch (err) {
      console.error('Failed loading user dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [profile.uid]);

  const handleStartQrisPayment = async (opts: {
    orderType: 'subscription' | 'credit_topup';
    targetId: string;
    targetName: string;
    amountIdr: number;
    creditsToGrant: number;
    targetRole?: SubscriptionPlan['minRole'];
  }) => {
    if (!firebaseUser) {
      setPaymentError('Silakan masuk ulang untuk membuat pembayaran QRIS.');
      return;
    }
    setPaymentError('');
    const key = `${opts.orderType}:${opts.targetId}`;
    setCreatingOrderKey(key);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid. Silakan masuk kembali.');

      const orderId = `NV-${Date.now().toString(36).toUpperCase()}-${createId('o').slice(-5).toUpperCase()}`;
      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId,
          amountIdr: Math.round(opts.amountIdr),
          customerName: profile.displayName || 'Pelanggan NgeeVibe',
          description:
            opts.orderType === 'subscription'
              ? `Langganan NgeeVibe ${opts.targetName}`
              : `Top-Up Kredit NgeeVibe ${opts.targetName}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal membuat transaksi QRIS NeetPay.');
      }

      const newOrder: Omit<PaymentOrder, 'createdAt' | 'updatedAt' | 'paidAt' | 'status' | 'fulfilled'> = {
        id: orderId,
        userId: profile.uid,
        userName: profile.displayName || 'Pelanggan NgeeVibe',
        orderType: opts.orderType,
        targetId: opts.targetId,
        targetName: opts.targetName,
        amountIdr: Math.round(opts.amountIdr),
        creditsToGrant: Math.round(opts.creditsToGrant),
        targetRole: opts.targetRole,
        paymentMethod: 'qris',
        provider: 'neetpay',
        providerTxId: data.providerTxId,
        qrString: data.qrString,
        qrImageUrl: data.qrImageUrl,
        checkoutUrl: data.checkoutUrl,
        expiresAt: Number(data.expiresAt) || Date.now() + 30 * 60_000,
      };

      await createPendingPaymentOrder(newOrder);
      const hydrated: PaymentOrder = {
        ...newOrder,
        status: 'pending',
        fulfilled: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPaymentOrders((prev) => [hydrated, ...prev]);
      setActiveOrder(hydrated);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Gagal membuat tagihan QRIS.');
    } finally {
      setCreatingOrderKey(null);
    }
  };

  const totalTokens = useMemo(
    () => usageLogs.reduce((acc, item) => acc + item.totalTokens, 0),
    [usageLogs]
  );

  const dailyChartData = useMemo(() => {
    const byDay = new Map<string, { day: string; tokens: number; requests: number }>();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      byDay.set(key, {
        day: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        tokens: 0,
        requests: 0,
      });
    }
    usageLogs.forEach((log) => {
      const key = new Date(log.createdAt).toISOString().slice(0, 10);
      const bucket = byDay.get(key);
      if (bucket) {
        bucket.tokens += log.totalTokens;
        bucket.requests += 1;
      }
    });
    return Array.from(byDay.values());
  }, [usageLogs]);

  const activePlan = plans.find((p) => p.id === profile.planId);
  const isAdmin = profile.role === 'super_admin' || profile.role === 'admin';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    try {
      await updateOwnDisplayName(profile.uid, displayName);
      onProfileUpdated(displayName.trim() || profile.displayName);
      setProfileNotice('Profil berhasil disimpan.');
    } catch {
      setProfileNotice('Gagal memperbarui profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems: Array<{ id: UserSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'projects', label: 'Proyek Saya', icon: FolderKanban },
    { id: 'models', label: 'Model AI', icon: Cpu },
    { id: 'credits', label: 'Saldo Kredit', icon: Coins },
    { id: 'usage', label: 'Riwayat Pemakaian', icon: Activity },
    { id: 'subscription', label: 'Langganan', icon: CreditCard },
    { id: 'settings', label: 'Pengaturan Profil', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#fafafb] dark:bg-[#0b0d11] text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 hidden md:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b]">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="text-lg font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NgeeVibe
          </button>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase">
            {profile.planId}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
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

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <button
              type="button"
              onClick={() => onOpenBuilder()}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>NgeeVibe Studio</span>
            </button>
            {onOpenPlayground && (
              <button
                type="button"
                onClick={onOpenPlayground}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <MessageSquareText className="w-4 h-4 shrink-0" />
                <span>Playground AI</span>
              </button>
            )}
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Super Admin</span>
              </button>
            )}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <div className="px-3 py-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {profile.displayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {profile.email || profile.role}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-1 w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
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
              aria-label="Kembali ke beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="text-base font-semibold text-slate-950 dark:text-white truncate">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
              {balance.balance.toFixed(1)} kredit
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Muat ulang data"
              aria-label="Muat ulang data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onOpenBuilder()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aplikasi baru</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="md:hidden flex overflow-x-auto gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b]">
          {navItems.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                section === id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Super Admin
            </button>
          )}
        </div>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Saldo kredit', value: balance.balance.toFixed(1), sub: `${balance.totalSpent.toFixed(1)} total terpakai` },
                  { label: 'Permintaan AI', value: String(usageLogs.length), sub: 'Eksekusi tercatat' },
                  { label: 'Token terpakai', value: totalTokens.toLocaleString('id-ID'), sub: 'Prompt + respons' },
                  { label: 'Proyek tersimpan', value: String(Math.max(cloudProjects.length, localProjects.length)), sub: `Paket ${activePlan?.name || profile.planId}` },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white font-mono tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Aktivitas token 7 hari terakhir
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Log pemakaian langsung</span>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #e2e8f0',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="tokens" name="Token" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {section === 'projects' && (
            <div className="space-y-4">
              {cloudProjects.length === 0 && localProjects.length === 0 ? (
                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Belum ada proyek
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Buat situs atau aplikasi web AI pertama Anda agar tersimpan di sini.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenBuilder()}
                    className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
                  >
                    Buka NgeeVibe Studio
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cloudProjects.map((proj) => (
                    <article
                      key={proj.id}
                      onClick={() => onOpenCloudProject(proj.id, proj.name, proj.description, proj.publishedSlug)}
                      className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-xl p-5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                          {proj.name}
                        </h3>
                        {proj.publishedSlug && (
                          <a
                            href={`/sites/${proj.publishedSlug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Tayang</span>
                          </a>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {proj.description || 'Proyek tersinkronisasi di cloud.'}
                      </p>
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                        <span>{proj.fileCount} file · v{proj.versionCount}</span>
                        <span className="font-sans">{formatRelativeTime(proj.updatedAt)}</span>
                      </div>
                    </article>
                  ))}
                  {localProjects
                    .filter((lp) => !cloudProjects.some((cp) => cp.id === lp.id))
                    .map((proj) => (
                      <article
                        key={proj.id}
                        onClick={() => onOpenBuilder(proj)}
                        className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-xl p-5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                            {proj.name}
                          </h3>
                          {proj.publishedSlug && (
                            <a
                              href={`/sites/${proj.publishedSlug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Tayang</span>
                            </a>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {proj.description || 'Draf lokal di peramban.'}
                        </p>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                          <span>{Object.keys(proj.files).length} file · lokal</span>
                          <span className="font-sans">{formatRelativeTime(proj.updatedAt)}</span>
                        </div>
                      </article>
                    ))}
                </div>
              )}
            </div>
          )}

          {section === 'models' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {models
                .filter((m) => m.enabled)
                .map((model) => {
                  const allowed = canUserAccessModel(profile.role, model.minTier);
                  return (
                    <div
                      key={model.id}
                      className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                            {model.displayName}
                          </h3>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {model.providerId}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                          {model.modelId} · min paket: {model.minTier}
                        </p>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                          {model.description || 'Endpoint AI multi-model terkonfigurasi.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {model.creditCostPerRequest} kr/req + {model.creditPer1kTokens}/1rb tok
                        </span>
                        <span className={allowed ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                          {allowed ? 'Tersedia' : `Perlu paket ${model.minTier}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {section === 'credits' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Saldo tersedia</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{balance.balance.toFixed(2)}</p>
                </div>
                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total diberikan</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{balance.totalGranted.toFixed(2)}</p>
                </div>
                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total terpakai</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{balance.totalSpent.toFixed(2)}</p>
                </div>
              </div>

              {paymentError && (
                <div className="px-4 py-3 rounded-xl text-xs font-medium bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                  {paymentError}
                </div>
              )}

              {/* Top-Up Kredit via QRIS NeetPay */}
              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">Top-Up Kredit via QRIS</h2>
                    <p className="text-xs text-slate-500">
                      Bayar pakai semua e-wallet &amp; mobile banking QRIS melalui NeetPay.
                    </p>
                  </div>
                  <span className={`text-xs font-medium ${qrisEnabled ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {qrisEnabled ? 'QRIS NeetPay aktif' : 'Menunggu aktivasi API NeetPay oleh admin'}
                  </span>
                </div>

                {packages.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada paket top-up aktif. Admin dapat menambahkan paket melalui Panel Admin &gt; Pembayaran QRIS.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {packages.map((pkg) => {
                      const totalCredits = pkg.credits + pkg.bonusCredits;
                      const busy = creatingOrderKey === `credit_topup:${pkg.id}`;
                      return (
                        <div
                          key={pkg.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                            pkg.popular
                              ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-semibold">{pkg.name}</h3>
                              {pkg.popular && (
                                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                  Favorit
                                </span>
                              )}
                            </div>
                            <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                              {totalCredits.toLocaleString('id-ID')}{' '}
                              <span className="text-xs font-sans font-normal text-slate-500">kredit</span>
                            </p>
                            {pkg.bonusCredits > 0 && (
                              <p className="text-[11px] text-emerald-600 font-medium">
                                Termasuk bonus +{pkg.bonusCredits.toLocaleString('id-ID')} kredit
                              </p>
                            )}
                            {pkg.description && (
                              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                                {pkg.description}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleStartQrisPayment({
                                orderType: 'credit_topup',
                                targetId: pkg.id,
                                targetName: pkg.name,
                                amountIdr: pkg.priceIdr,
                                creditsToGrant: totalCredits,
                              })
                            }
                            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white cursor-pointer disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <QrCode className="w-3.5 h-3.5" />
                            )}
                            <span>{formatRupiah(pkg.priceIdr)} · Bayar QRIS</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Riwayat Pesanan QRIS */}
              {paymentOrders.length > 0 && (
                <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                    Riwayat pembayaran QRIS
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-medium">Order ID</th>
                          <th className="text-left px-4 py-2.5 font-medium">Item</th>
                          <th className="text-right px-4 py-2.5 font-medium">Nominal</th>
                          <th className="text-left px-4 py-2.5 font-medium">Status</th>
                          <th className="text-right px-4 py-2.5 font-medium">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {paymentOrders.map((ord) => (
                          <tr key={ord.id}>
                            <td className="px-4 py-2.5 font-mono">{ord.id}</td>
                            <td className="px-4 py-2.5">
                              {ord.targetName}{' '}
                              <span className="text-slate-400">
                                ({ord.orderType === 'subscription' ? 'Langganan' : 'Top-Up'})
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {formatRupiah(ord.amountIdr)}
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={
                                  ord.status === 'paid'
                                    ? 'text-emerald-600 font-medium'
                                    : ord.status === 'pending'
                                      ? 'text-amber-600 font-medium'
                                      : 'text-slate-500'
                                }
                              >
                                {ord.status === 'paid'
                                  ? ord.fulfilled
                                    ? 'Lunas & Aktif'
                                    : 'Terverifikasi'
                                  : ord.status === 'pending'
                                    ? 'Menunggu bayar'
                                    : ord.status === 'expired'
                                      ? 'Kedaluwarsa'
                                      : 'Gagal'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {ord.status === 'pending' ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveOrder(ord)}
                                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                                >
                                  Lihat QR
                                </button>
                              ) : (
                                <span className="text-slate-400">{formatRelativeTime(ord.createdAt)}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                  Transaksi kredit
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-medium">Jenis</th>
                        <th className="text-left px-4 py-2.5 font-medium">Catatan</th>
                        <th className="text-right px-4 py-2.5 font-medium">Jumlah</th>
                        <th className="text-right px-4 py-2.5 font-medium">Saldo akhir</th>
                        <th className="text-right px-4 py-2.5 font-medium">Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {transactions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                            Belum ada transaksi kredit tercatat.
                          </td>
                        </tr>
                      ) : (
                        transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="px-4 py-2.5 font-mono uppercase">{tx.type}</td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{tx.note}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium ${
                                tx.amount >= 0 ? 'text-emerald-600' : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {tx.balanceAfter.toFixed(2)}
                            </td>
                            <td className="px-4 py-2.5 text-right text-slate-500">
                              {formatRelativeTime(tx.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'usage' && (
            <div className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
                Riwayat eksekusi AI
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
                    {usageLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                          Belum ada log pemakaian AI.
                        </td>
                      </tr>
                    ) : (
                      usageLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 font-mono">{log.providerId}</td>
                          <td className="px-4 py-2.5 font-mono">{log.modelId}</td>
                          <td className="px-4 py-2.5">
                            <span className={log.status === 'success' ? 'text-emerald-600' : 'text-red-600'}>
                              {log.status === 'success' ? 'berhasil' : 'gagal'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {log.totalTokens.toLocaleString('id-ID')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {log.creditsCharged.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {log.latencyMs}ms
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-500">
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

          {section === 'subscription' && (
            <div className="space-y-4">
              {paymentError && (
                <div className="px-4 py-3 rounded-xl text-xs font-medium bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                  {paymentError}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {plans.map((plan) => {
                  const isCurrent = plan.id === profile.planId;
                  const priceIdr = getPlanPriceIdr(plan);
                  const busy = creatingOrderKey === `subscription:${plan.id}`;
                  return (
                    <div
                      key={plan.id}
                      className={`bg-white dark:bg-[#13161d] border rounded-xl p-6 flex flex-col justify-between gap-5 ${
                        isCurrent ? 'border-blue-600' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-slate-950 dark:text-white">
                            {plan.name}
                          </h3>
                          {isCurrent && (
                            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                          {formatRupiah(priceIdr)}
                          <span className="text-xs font-sans font-normal text-slate-500"> / bln</span>
                        </p>
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                          {plan.description}
                        </p>
                        <div className="mt-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                          <div className="font-mono tabular-nums">
                            {plan.monthlyCredits.toLocaleString('id-ID')} kredit / bulan
                          </div>
                          <div className="font-mono tabular-nums">
                            Hingga {plan.maxProjects} proyek tersimpan
                          </div>
                          <div>Akses model hingga paket {plan.minRole}</div>
                        </div>
                      </div>
                      {isCurrent ? (
                        <p className="text-[11px] text-slate-500">
                          Paket langganan Anda saat ini.
                        </p>
                      ) : priceIdr > 0 ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleStartQrisPayment({
                              orderType: 'subscription',
                              targetId: plan.id,
                              targetName: plan.name,
                              amountIdr: priceIdr,
                              creditsToGrant: plan.monthlyCredits,
                              targetRole: plan.minRole,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <QrCode className="w-3.5 h-3.5" />
                          )}
                          <span>Langganan via QRIS</span>
                        </button>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Paket gratis bawaan.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Pembayaran QRIS diproses melalui gateway NeetPay. Setelah pembayaran berhasil diverifikasi, admin atau sistem sinkronisasi mengaktifkan paket &amp; kredit bonus Anda.
              </p>
            </div>
          )}

          {section === 'settings' && (
            <form
              onSubmit={handleSaveProfile}
              className="max-w-lg bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">Pengaturan profil</h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nama tampilan
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={100}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Email
                </label>
                <input
                  type="text"
                  value={profile.email || ''}
                  readOnly
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>Peran: {profile.role}</span>
                <span>Paket: {profile.planId}</span>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan profil'}
                </button>
                {profileNotice && <span className="text-xs text-slate-500">{profileNotice}</span>}
              </div>
            </form>
          )}
        </main>
      </div>
      <QrisPaymentModal
        open={Boolean(activeOrder)}
        order={activeOrder}
        firebaseUser={firebaseUser}
        userProfile={profile}
        onClose={() => setActiveOrder(null)}
        onOrderUpdated={(updated) => {
          setActiveOrder(updated);
          setPaymentOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        }}
        onFulfilled={() => {
          void loadData();
          onAccountRefreshed?.();
        }}
      />
    </div>
  );
}
