import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import LandingPageView from './components/LandingPageView';
import PlaygroundChat from './components/PlaygroundChat';
import SandboxesView from './components/SandboxesView';
import AssetLibraryView from './components/AssetLibraryView';
import AdminDashboard from './components/AdminDashboard';
import AuthModal from './components/AuthModal';
import { subscribeAuth, syncUserProfile, logoutUser } from './services/firebase';
import type { UserProfile, Model3DItem, BuildMode } from './types';

// Default initial user state is Super Admin (ezzaheni@gmail.com) matching firestore.rules bootstrap rule
const DEFAULT_USER: UserProfile = {
  uid: 'superadmin_bootstrap',
  displayName: 'Ezza Heni',
  email: 'ezzaheni@gmail.com',
  role: 'super_admin',
  status: 'active',
  planId: 'plan_unlimited',
  credits: 999999,
};

export default function App() {
  // CRITICAL REQUIREMENT:
  // "Maksud landing page nya tetap ada , nah tapi halaman chat nya taruh di tengah"
  // "Setelah login pun seperti itu"
  // Both initially AND after login, the default page is 'home' (Landing Page with the Chat right in the center!)
  const [activeTab, setActiveTab] = useState<'home' | 'studio' | 'sandboxes' | 'assets' | 'admin'>('home');
  const [currentUser, setCurrentUser] = useState<UserProfile>(DEFAULT_USER);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Studio launch state when transitioning from landing page chat to full dual-pane studio
  const [studioPrompt, setStudioPrompt] = useState<string>('');
  const [studioMode, setStudioMode] = useState<BuildMode>('threejs-3d');

  // Sync with Firebase Auth state
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      if (user) {
        const profile = await syncUserProfile(user);
        setCurrentUser(profile);
        // Important: Stay on 'home' even after login as user requested!
      }
    });
    return () => unsub();
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser({
      uid: 'guest_' + Date.now(),
      displayName: 'Guest User',
      email: 'guest@ngeebuild.dev',
      role: 'free',
      status: 'active',
      planId: 'plan_free',
      credits: 500,
    });
  };

  const handleDeductCredits = (amount: number) => {
    setCurrentUser((prev) => ({
      ...prev,
      credits: Math.max(0, prev.credits - amount),
    }));
  };

  const handleOpenStudioWithPrompt = (prompt: string, mode: BuildMode) => {
    setStudioPrompt(prompt);
    setStudioMode(mode);
    setActiveTab('studio');
  };

  const handleSelectAssetForPrompt = (model: Model3DItem) => {
    setStudioPrompt(`Integrasikan model 3D "${model.name}" (${model.category}) dari catalog CC0 Free 3D Models ke dalam Three.js scene.`);
    setActiveTab('studio');
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-100">
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
      />

      {/* Main View Area */}
      <main className="flex-1 w-full overflow-hidden relative">
        {/* TAB 1: LANDING PAGE WITH CENTERED PLAYGROUND CHAT (DEFAULT & AFTER LOGIN) */}
        {activeTab === 'home' && (
          <LandingPageView
            userCredits={currentUser.credits}
            onOpenStudioWithPrompt={handleOpenStudioWithPrompt}
            onOpenSandboxes={() => setActiveTab('sandboxes')}
            onOpenAssetLibrary={() => setActiveTab('assets')}
            onOpenFullStudio={() => setActiveTab('studio')}
          />
        )}

        {/* TAB 2: FULLSCREEN WORKSPACE / STUDIO DUAL-PANE */}
        {activeTab === 'studio' && (
          <PlaygroundChat
            userCredits={currentUser.credits}
            onDeductCredits={handleDeductCredits}
            onOpenAssetLibrary={() => setActiveTab('assets')}
            initialPrompt={studioPrompt}
            initialMode={studioMode}
          />
        )}

        {/* TAB 3: Sandboxes Gallery & Runner */}
        {activeTab === 'sandboxes' && (
          <SandboxesView
            onRunInPlayground={(code) => {
              setActiveTab('studio');
            }}
          />
        )}

        {/* TAB 4: 3D Asset Library */}
        {activeTab === 'assets' && (
          <AssetLibraryView onSelectForPrompt={handleSelectAssetForPrompt} />
        )}

        {/* TAB 5: Super Admin Suite */}
        {activeTab === 'admin' && <AdminDashboard currentUser={currentUser} />}
      </main>

      {/* Authentication Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSetUser={(profile) => {
            setCurrentUser(profile);
            // Explicitly ensure user stays on landing page with centered chat after login:
            setActiveTab('home');
          }}
        />
      )}
    </div>
  );
}
