import React from 'react';
import {
  Sparkles,
  MessageSquareCode,
  Layers,
  Box,
  ShieldAlert,
  Zap,
  LogIn,
  LogOut,
  LayoutTemplate,
} from 'lucide-react';
import type { UserProfile } from '../types';

interface NavbarProps {
  activeTab: 'home' | 'studio' | 'sandboxes' | 'assets' | 'admin';
  setActiveTab: (tab: 'home' | 'studio' | 'sandboxes' | 'assets' | 'admin') => void;
  currentUser: UserProfile;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export default function Navbar({
  activeTab,
  setActiveTab,
  currentUser,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const isSuperAdmin = currentUser.role === 'super_admin' || currentUser.email === 'ezzaheni@gmail.com';
  const isAdmin = isSuperAdmin || currentUser.role === 'admin';

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between select-none shrink-0 z-40">
      {/* Brand & Main Tabs */}
      <div className="flex items-center gap-6 sm:gap-8">
        <div
          className="flex items-center gap-2.5 cursor-pointer"
          onClick={() => setActiveTab('home')}
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
            <Sparkles className="w-4 h-4 text-slate-950 font-bold" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-white">
                Ngee<span className="text-sky-400">Build</span>
              </span>
              <span className="text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.2 rounded font-mono">
                AI Studio
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1">
          {/* Default / Primary Tab: Landing Page with Centered Chat */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'home'
                ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <LayoutTemplate className="w-4 h-4" />
            <span>Beranda & Chat</span>
          </button>

          {/* Full Workspace Studio */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'studio'
                ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <MessageSquareCode className="w-4 h-4" />
            <span className="hidden sm:inline">Studio</span>
            <span className="sm:hidden">Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sandboxes')}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'sandboxes'
                ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Sandboxes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('assets')}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'assets'
                ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>3D Assets</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-sm'
                  : 'text-rose-400/70 hover:text-rose-300 hover:bg-slate-900'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Admin</span>
            </button>
          )}
        </nav>
      </div>

      {/* User Info & Actions */}
      <div className="flex items-center gap-3">
        {/* Credit pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-slate-900 border border-slate-800 rounded-full text-xs font-mono text-sky-400">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          <span>{currentUser.credits.toLocaleString()} pts</span>
        </div>

        {/* User Role & Profile */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="text-right hidden md:block">
            <span className="text-xs font-semibold text-slate-200 block">{currentUser.displayName}</span>
            <span
              className={`text-[10px] font-mono uppercase px-1.5 py-0.2 rounded font-semibold ${
                isSuperAdmin
                  ? 'bg-rose-500/20 text-rose-300'
                  : isAdmin
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {currentUser.role.replace('_', ' ')}
            </span>
          </div>

          <div
            onClick={onOpenAuth}
            className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-sky-400 cursor-pointer hover:border-sky-500 transition-colors"
            title={`${currentUser.email} (${currentUser.role})`}
          >
            {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : 'U'}
          </div>

          <button
            type="button"
            onClick={currentUser.uid.startsWith('guest_') ? onOpenAuth : onLogout}
            title={currentUser.uid.startsWith('guest_') ? 'Masuk / Ubah Akun' : 'Keluar'}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {currentUser.uid.startsWith('guest_') ? (
              <LogIn className="w-4 h-4 text-sky-400" />
            ) : (
              <LogOut className="w-4 h-4 text-slate-400 hover:text-rose-400" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
