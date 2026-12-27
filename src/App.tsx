import React, { useCallback, useEffect, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Box, CheckCircle2, LogIn, LogOut, Moon, Sun, XCircle } from 'lucide-react';
import { AdminAssetLibraryView } from './components/AdminAssetLibraryView';
import { auth } from './firebase';
import { ensureUserAccount, fetchAdmin3DAssets } from './services/saasStore';
import type { Admin3DAsset, UserProfile } from './types';

const GUEST_PROFILE: UserProfile = {
  uid: 'guest',
  displayName: 'Guest Viewer',
  role: 'free',
  status: 'active',
  planId: 'free',
  createdAt: 0,
  updatedAt: 0,
};

export function App() {
  const [dark, setDark] = useState(true);
  const [profile, setProfile] = useState<UserProfile>(GUEST_PROFILE);
  const [authReady, setAuthReady] = useState(false);
  const [assets, setAssets] = useState<Admin3DAsset[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [dark]);

  const loadAssets = useCallback(async () => {
    try {
      const list = await fetchAdmin3DAssets();
      setAssets(list);
    } catch {
      // Public/guest sessions may not have Firestore read access yet
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const { profile: ensured } = await ensureUserAccount(user);
          setProfile(ensured);
        } catch {
          setProfile({
            uid: user.uid,
            displayName: user.displayName || user.email || 'Admin',
            email: user.email || undefined,
            role: 'admin',
            status: 'active',
            planId: 'free',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
        }
        await loadAssets();
      } else {
        setProfile(GUEST_PROFILE);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadAssets]);

  const handleSignIn = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      notify('ok', 'Berhasil masuk.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      notify('ok', 'Berhasil keluar.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal keluar.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f5f0] text-[#111110] dark:bg-[#0c0d0e] dark:text-[#f4f3ee] transition-colors">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Box className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold leading-none tracking-tight">NgeeVibe</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">3D Asset Library &amp; Global Vehicles</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {authReady && auth.currentUser ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300">
                  {profile.displayName}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk Admin</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <AdminAssetLibraryView
          assets={assets}
          profile={profile}
          onRefresh={loadAssets}
          notify={notify}
        />
      </main>

      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg border ${
            toast.type === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-red-600 text-white border-red-500'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default App;
