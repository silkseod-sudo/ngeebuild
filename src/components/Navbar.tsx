import React, { useState, useRef, useLayoutEffect } from 'react';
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
  Menu,
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const isSuperAdmin = currentUser.role === 'super_admin' || currentUser.email === 'ezzaheni@gmail.com';
  const isAdmin = isSuperAdmin || currentUser.role === 'admin';

  const formatRole = (role: string) => {
    switch (role) {
      case 'super_admin':
        return 'SUPER ADMIN';
      case 'admin':
        return 'ADMIN';
      case 'premium':
        return 'PREMIUM';
      case 'pro':
        return 'PRO';
      default:
        return 'GRATIS';
    }
  };

  const navItems = [
    { id: 'home' as const, label: 'Beranda & Obrolan', icon: LayoutTemplate },
    { id: 'studio' as const, label: 'Studio Kerja', icon: MessageSquareCode },
    { id: 'sandboxes' as const, label: 'Koleksi Sandbox', icon: Layers },
    { id: 'assets' as const, label: 'Pustaka Aset 3D', icon: Box },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'Panel Admin', icon: ShieldAlert }] : []),
  ];

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const btn = tabRefs.current[activeTab];
      const nav = navRef.current;
      if (!btn || !nav) return;
      setIndicator({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true,
      });
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeTab, isAdmin]);

  const handleSelectTab = (tab: 'home' | 'studio' | 'sandboxes' | 'assets' | 'admin') => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="h-16 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between select-none shrink-0 z-40 sticky top-0">
        {/* Brand */}
        <div className="flex items-center gap-3 sm:gap-6">
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => handleSelectTab('home')}
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 flex items-center justify-center shadow-md shadow-sky-500/20 shrink-0">
              <Sparkles className="w-4 h-4 text-slate-950 font-bold" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-white">
                  Ngee<span className="text-sky-400">Build</span>
                </span>
                <span className="text-[9px] sm:text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.2 rounded font-mono hidden sm:inline">
                  Studio AI
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav ref={navRef} className="hidden lg:flex items-center gap-1 ml-2 relative">
            {indicator.ready && (
              <span
                aria-hidden="true"
                className={`absolute top-0 bottom-0 rounded-xl border pointer-events-none transition-[transform,width,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeTab === 'admin'
                    ? 'bg-rose-500/15 border-rose-500/30 shadow-sm'
                    : 'bg-sky-500/15 border-sky-500/30 shadow-sm'
                }`}
                style={{
                  transform: `translate3d(${indicator.left}px, 0, 0)`,
                  width: `${indicator.width}px`,
                }}
              />
            )}
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isItemAdmin = item.id === 'admin';
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative z-10 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border border-transparent transition-colors duration-200 cursor-pointer ${
                    isActive
                      ? isItemAdmin
                        ? 'text-rose-400'
                        : 'text-sky-400'
                      : isItemAdmin
                      ? 'text-rose-400/70 hover:text-rose-300 hover:bg-slate-900/70'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Status & Mobile Toggle */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Credit pill */}
          <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 bg-slate-900 border border-slate-800 rounded-full text-[11px] sm:text-xs font-mono text-sky-400">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{currentUser.credits > 9999 ? '999rb+' : `${currentUser.credits.toLocaleString()} poin`}</span>
          </div>

          {/* User Role & Profile on desktop */}
          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-800">
            <div className="text-right hidden md:block">
              <span className="text-xs font-semibold text-slate-200 block truncate max-w-[120px]">
                {currentUser.displayName}
              </span>
              <span
                className={`text-[9px] font-mono uppercase px-1.5 py-0.2 rounded font-semibold ${
                  isSuperAdmin
                    ? 'bg-rose-500/20 text-rose-300'
                    : isAdmin
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {formatRole(currentUser.role)}
              </span>
            </div>

            <div
              onClick={onOpenAuth}
              className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-sky-400 cursor-pointer hover:border-sky-500 transition-colors shrink-0"
              title={`${currentUser.email} (${formatRole(currentUser.role)})`}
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

          {/* Mobile hamburger button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Buka menu navigasi"
            className="lg:hidden p-2 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer / Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-16 z-40 bg-slate-950/98 border-b border-slate-800 backdrop-blur-2xl p-4 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex flex-col gap-1.5 mb-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isItemAdmin = item.id === 'admin';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-all w-full text-left cursor-pointer ${
                    isActive
                      ? isItemAdmin
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-900/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {isActive && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-sky-400" />}
                </button>
              );
            })}
          </div>

          {/* Mobile User Profile Card */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                onClick={() => {
                  onOpenAuth();
                  setMobileMenuOpen(false);
                }}
                className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-sky-400 cursor-pointer"
              >
                {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : 'U'}
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-200 block truncate max-w-[160px]">
                  {currentUser.displayName}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {formatRole(currentUser.role)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentUser.uid.startsWith('guest_')) onOpenAuth();
                else onLogout();
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs text-slate-300 cursor-pointer"
            >
              {currentUser.uid.startsWith('guest_') ? (
                <>
                  <LogIn className="w-3.5 h-3.5 text-sky-400" />
                  <span>Masuk Akun</span>
                </>
              ) : (
                <>
                  <LogOut className="w-3.5 h-3.5 text-rose-400" />
                  <span>Keluar Akun</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
