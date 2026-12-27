import React, { useState } from 'react';
import { LogIn, Sparkles, Mail, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { loginWithEmail, loginWithGoogle, loginAsGuest } from '../services/firebase';
import type { UserProfile } from '../types';

interface AuthModalProps {
  onClose: () => void;
  onSetUser: (profile: UserProfile) => void;
}

export default function AuthModal({ onClose, onSetUser }: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const isSuper = email === 'ezzaheni@gmail.com';
      await loginWithEmail(email, password);
      onSetUser({
        uid: 'user_' + Date.now(),
        displayName: email.split('@')[0],
        email,
        role: isSuper ? 'super_admin' : 'free',
        status: 'active',
        planId: isSuper ? 'plan_unlimited' : 'plan_starter',
        credits: isSuper ? 999999 : 500,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Login gagal');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuperAdminDemo = () => {
    onSetUser({
      uid: 'superadmin_bootstrap',
      displayName: 'Ezza Heni (Super Admin)',
      email: 'ezzaheni@gmail.com',
      role: 'super_admin',
      status: 'active',
      planId: 'plan_unlimited',
      credits: 999999,
    });
    onClose();
  };

  const handleGuestDemo = () => {
    onSetUser({
      uid: 'guest_' + Date.now(),
      displayName: 'Guest Engineer',
      email: 'guest@ngeebuild.dev',
      role: 'free',
      status: 'active',
      planId: 'plan_free',
      credits: 500,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-sky-500/10 text-sky-400 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </span>
            <h2 className="text-base font-bold text-slate-100">Autentikasi NgeeBuild</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Email Pengguna</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                required
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 outline-none focus:border-sky-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Kata Sandi</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 outline-none focus:border-sky-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-xl text-xs transition-colors cursor-pointer mt-2 shadow-lg shadow-sky-500/20"
          >
            {isLoading ? 'Memproses...' : 'Masuk / Daftar Akun'}
          </button>
        </form>

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-slate-800"></div>
          <span className="flex-shrink mx-3 text-[10px] text-slate-500 uppercase font-mono">Akses Cepat</span>
          <div className="flex-grow border-t border-slate-800"></div>
        </div>

        {/* 1-Click Bootstrap Super Admin & Guest Access */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleSuperAdminDemo}
            className="w-full py-2.5 px-3 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-rose-400" />
            <span>Masuk sebagai Super Admin (ezzaheni@gmail.com)</span>
          </button>

          <button
            type="button"
            onClick={handleGuestDemo}
            className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-slate-400" />
            <span>Lanjut sebagai Tamu (Mode Bebas)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
