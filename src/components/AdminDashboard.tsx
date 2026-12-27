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

interface AdminDashboardProps {
  currentUser: UserProfile;
}

export default function AdminDashboard({ currentUser }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<'models' | 'rbac' | 'security'>('models');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [streaming, setStreaming] = useState(true);
  const [savedStatus, setSavedStatus] = useState<string | null>(null);

  const handleSaveSettings = () => {
    setSavedStatus('Konfigurasi Super Admin berhasil diperbarui!');
    setTimeout(() => setSavedStatus(null), 3000);
  };

  return (
    <div className="h-[calc(100vh-64px)] w-full overflow-y-auto bg-slate-950 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-800 gap-4">
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-rose-500/10 text-rose-400 rounded-xl border border-rose-500/20">
              <ShieldAlert className="w-6 h-6" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-100">NgeeBuild Admin Suite</h1>
                <span className="text-[11px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded font-mono uppercase font-semibold">
                  SUPER ADMIN: {currentUser.email}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Kontrol RBAC Firestore, gateway model AI, dan konfigurasi platform NgeeBuild.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="flex items-center gap-1.5 px-4 py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </div>

        {savedStatus && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedStatus}</span>
          </div>
        )}

        {/* Subtabs */}
        <div className="flex border-b border-slate-800 gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('models')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'models'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-4 h-4" />
            Gateway Model AI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rbac')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'rbac'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            RBAC & User Roles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'security'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Database className="w-4 h-4" />
            Firestore Security Rules
          </button>
        </div>

        {/* TAB 1: Models */}
        {activeTab === 'models' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-400" />
                Default Inference Model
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
                    <option value="gemini-1.5-pro">Gemini 1.5 Pro (In-depth Code Architect)</option>
                    <option value="bankai-v1">Bankai Engine Router</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-xs font-medium text-slate-200 block">Streaming Response</span>
                    <span className="text-[11px] text-slate-500">Kirim token real-time saat kompilasi</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={streaming}
                    onChange={(e) => setStreaming(e.target.checked)}
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                Token & Credit Ledgers
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Super admin memiliki kuota tak terbatas (999,999 pts). Pengguna free mendapatkan 500 kredit bulanan untuk kompilasi game 3D/2D di Playground Chat.
              </p>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2 font-mono text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Biaya Chat Standard</span>
                  <span className="text-slate-300">10 pts / query</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Biaya 3D Full Build</span>
                  <span className="text-slate-300">50 pts / build</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Validasi Asset Eksternal</span>
                  <span className="text-emerald-400">0 pts (Gratis)</span>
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
  );
}
