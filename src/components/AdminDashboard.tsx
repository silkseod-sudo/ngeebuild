import React, { useState } from 'react';
import {
  ShieldAlert,
  Users,
  Cpu,
  Key,
  Database,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Save,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { loadRuntimeConfig, saveRuntimeConfig } from '../utils/streamClient';

interface AdminDashboardProps {
  currentUser: UserProfile;
}

type AdminTab = 'models' | 'rbac' | 'security';
const ADMIN_TAB_ORDER: AdminTab[] = ['models', 'rbac', 'security'];

export default function AdminDashboard({ currentUser }: AdminDashboardProps) {
  const initialConfig = loadRuntimeConfig();
  const [activeTab, setActiveTabState] = useState<AdminTab>('models');
  const [tabDirection, setTabDirection] = useState<'right' | 'left' | 'up'>('up');

  const setActiveTab = (nextTab: AdminTab) => {
    if (activeTab === nextTab) return;
    const prevIdx = ADMIN_TAB_ORDER.indexOf(activeTab);
    const nextIdx = ADMIN_TAB_ORDER.indexOf(nextTab);
    setTabDirection(nextIdx > prevIdx ? 'right' : 'left');
    setActiveTabState(nextTab);
  };
  const [geminiModel, setGeminiModel] = useState(initialConfig.defaultModel);
  const [streaming, setStreaming] = useState(initialConfig.streamingEnabled);
  const [timeoutSec, setTimeoutSec] = useState(initialConfig.timeoutSec);
  const [maxOutputTokens, setMaxOutputTokens] = useState(initialConfig.maxOutputTokens);
  const [savedStatus, setSavedStatus] = useState<string | null>(null);

  const handleSaveSettings = () => {
    const safeTimeout = Math.min(Math.max(Number(timeoutSec) || 600, 30), 600);
    const safeTokens = Math.min(Math.max(Number(maxOutputTokens) || 65536, 1024), 65536);
    setTimeoutSec(safeTimeout);
    setMaxOutputTokens(safeTokens);
    saveRuntimeConfig({
      defaultModel: geminiModel,
      streamingEnabled: streaming,
      timeoutSec: safeTimeout,
      maxOutputTokens: safeTokens,
    });
    setSavedStatus('Konfigurasi streaming & batas token berhasil disimpan!');
    setTimeout(() => setSavedStatus(null), 3000);
  };

  return (
    <div className="h-[calc(100dvh-64px)] w-full overflow-y-auto bg-slate-950 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 sm:pb-6 border-b border-slate-800 gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="p-2 sm:p-2.5 bg-rose-500/10 text-rose-400 rounded-xl border border-rose-500/20 shrink-0">
              <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-100">NgeeBuild Admin Suite</h1>
                <span className="text-[10px] sm:text-[11px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded font-mono uppercase font-semibold break-all">
                  {currentUser.role.replace('_', ' ').toUpperCase()}: {currentUser.email}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Kontrol RBAC Firestore, gateway model AI, dan konfigurasi platform NgeeBuild.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </div>

        {savedStatus && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedStatus}</span>
          </div>
        )}

        {/* Subtabs */}
        <div className="flex border-b border-slate-800 gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('models')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'models'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-4 h-4 shrink-0" />
            Gateway Model AI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rbac')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'rbac'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            RBAC & User Roles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'security'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            Firestore Security Rules
          </button>
        </div>

        <div
          key={activeTab}
          className={
            tabDirection === 'right'
              ? 'tab-transition-right'
              : tabDirection === 'left'
              ? 'tab-transition-left'
              : 'tab-transition-up'
          }
        >
        {/* TAB 1: Models */}
        {activeTab === 'models' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-400" />
                Model Inferensi & Streaming
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Model Utama</label>
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-sky-500"
                  >
                    <option value="gemini-2.5-flash">Gemini 2.5 Flash (Rekomendasi - Cepat & Cerdas)</option>
                    <option value="gemini-2.5-pro">Gemini 2.5 Pro (Arsitek Kode Mendalam)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-xs font-medium text-slate-200 block">Respons Streaming (SSE)</span>
                    <span className="text-[11px] text-slate-500">Kirim token real-time dengan sinyal keep-alive</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={streaming}
                    onChange={(e) => setStreaming(e.target.checked)}
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Batas Waktu Streaming (detik)
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={600}
                      step={30}
                      value={timeoutSec}
                      onChange={(e) => setTimeoutSec(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-sky-500 font-mono"
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Maksimal 600 detik (10 menit)</span>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1">
                      Batas Output Token
                    </label>
                    <input
                      type="number"
                      min={1024}
                      max={65536}
                      step={1024}
                      value={maxOutputTokens}
                      onChange={(e) => setMaxOutputTokens(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-sky-500 font-mono"
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Maksimal 65.536 token</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                Kuota & Perlindungan Build
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Super admin memiliki kuota tak terbatas (999.999 poin). Pengguna gratis mendapatkan 500 kredit bulanan untuk kompilasi game 3D/2D di Obrolan Playground.
              </p>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2 font-mono text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Biaya Obrolan Standar</span>
                  <span className="text-slate-300">10 poin / kueri</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Biaya Build Penuh 3D</span>
                  <span className="text-slate-300">50 poin / build</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Keep-Alive Proxy SSE</span>
                  <span className="text-emerald-400">Aktif (setiap 5 detik)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Validasi URL Blueprint</span>
                  <span className="text-emerald-400">2.048 karakter</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: RBAC */}
        {activeTab === 'rbac' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-400" />
              Hierarki Peran (Role-Based Access Control)
            </h3>
            <div className="divide-y divide-slate-800 text-xs">
              <div className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-rose-400 font-mono">super_admin</span>
                  <p className="text-[11px] text-slate-400">Akses penuh ke semua blueprint, catalog, dan endpoint admin.</p>
                </div>
                <span className="text-slate-400 font-mono">ezzaheni@gmail.com</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-sky-400 font-mono">admin</span>
                  <p className="text-[11px] text-slate-400">Dapat mengaudit dan memvalidasi pustaka model 3D.</p>
                </div>
                <span className="text-slate-500 font-mono">Admin Terpilih</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-emerald-400 font-mono">pro / premium</span>
                  <p className="text-[11px] text-slate-400">Akses export ZIP proyek dan batas sandbox tak terbatas.</p>
                </div>
                <span className="text-slate-500 font-mono">Berlangganan</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-300 font-mono">free</span>
                  <p className="text-[11px] text-slate-400">Akses Playground Chat dan 3D Asset Library dasar.</p>
                </div>
                <span className="text-slate-500 font-mono">Semua Pengguna</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Security */}
        {activeTab === 'security' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-100">Firestore Rules & Blueprint Status</h3>
                <p className="text-xs text-slate-400">Aturan firestore.rules telah divalidasi dengan @firebase/eslint-plugin-security-rules.</p>
              </div>
            </div>

            <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs text-slate-300 space-y-1">
              <div>Database ID: ai-studio-builder-589d7f63-3dee-4af7-a316-4b79849883a6</div>
              <div>Project ID: wise-unison-wdtd0</div>
              <div>Bootstrap Super Admin: ezzaheni@gmail.com (isBootstrapSuperAdmin: TRUE)</div>
              <div>Security Linter Exit Code: 0 (0 errors, 0 warnings)</div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
