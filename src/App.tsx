import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import { HomeView } from './components/HomeView';
import { LegalPage } from './components/LegalPage';
import PlaygroundChat from './components/PlaygroundChat';
import SandboxesView from './components/SandboxesView';
import AssetLibraryView from './components/AssetLibraryView';
import AdminDashboard from './components/AdminDashboard';
import AuthModal from './components/AuthModal';
import { subscribeAuth, syncUserProfile, logoutUser } from './services/firebase';
import { loadProjects, saveProjects, loadTheme, saveTheme } from './utils/storage';
import type {
  UserProfile,
  Model3DItem,
  BuildMode,
  BuilderProject,
  ChatAttachment,
  LegalSection,
} from './types';
import type { StarterTemplate } from './templates';
import type { GameStarterTemplate } from './gameTemplates';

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

type AppTab = 'home' | 'studio' | 'sandboxes' | 'assets' | 'admin';
const TAB_ORDER: AppTab[] = ['home', 'studio', 'sandboxes', 'assets', 'admin'];

function inferBuildModeFromPrompt(prompt: string): BuildMode {
  const lower = (prompt || '').toLowerCase();
  if (/3d|three\.?js|webgl|balap|racing|mansion|horror|open world|karakter|mobil|motor/.test(lower)) {
    return 'threejs-3d';
  }
  if (/game|arcade|2d|phaser|pixi|platformer|snake|flappy|shooter/.test(lower)) {
    return 'arcade-2d';
  }
  if (/landing|portofolio|portfolio|profil|company/.test(lower)) {
    return 'landing-page';
  }
  return 'react-web';
}

export default function App() {
  const [activeTab, setActiveTabState] = useState<AppTab>('home');
  const [tabDirection, setTabDirection] = useState<'right' | 'left' | 'up'>('up');
  const [legalSection, setLegalSection] = useState<LegalSection | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return loadTheme();
    } catch {
      return 'dark';
    }
  });
  const [projects, setProjects] = useState<BuilderProject[]>(() => loadProjects());
  const [currentUser, setCurrentUser] = useState<UserProfile>(DEFAULT_USER);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Sync theme class with <html> element for Tailwind class-based dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      saveTheme(theme);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const setActiveTab = (nextTab: AppTab) => {
    setLegalSection(null);
    if (activeTab === nextTab) return;
    const prevIdx = TAB_ORDER.indexOf(activeTab);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    setTabDirection(nextIdx > prevIdx ? 'right' : 'left');
    setActiveTabState(nextTab);
  };

  // Studio launch state when transitioning from landing page / sandboxes to dual-pane studio
  const [studioPrompt, setStudioPrompt] = useState<string>('');
  const [studioMode, setStudioMode] = useState<BuildMode>('threejs-3d');
  const [studioCode, setStudioCode] = useState<string>('');

  // Sync with Firebase Auth state
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      if (user) {
        const profile = await syncUserProfile(user);
        setCurrentUser(profile);
      }
    });
    return () => unsub();
  }, []);

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser({
      uid: 'guest_' + Date.now(),
      displayName: 'Guest User',
      email: 'guest@ngeevibe.dev',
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
    setStudioCode('');
    setStudioPrompt(prompt);
    setStudioMode(mode);
    setActiveTab('studio');
  };

  const handleStartFromPrompt = (prompt: string, _attachment: ChatAttachment | null) => {
    handleOpenStudioWithPrompt(prompt, inferBuildModeFromPrompt(prompt));
  };

  const handleOpenPlayground = (initialPrompt?: string) => {
    setStudioCode('');
    setStudioPrompt(initialPrompt || '');
    if (initialPrompt) {
      setStudioMode(inferBuildModeFromPrompt(initialPrompt));
    }
    setActiveTab('studio');
  };

  const handleOpenTemplate = (template: StarterTemplate) => {
    handleOpenStudioWithPrompt(template.prompt, 'react-web');
  };

  const handleOpenGameTemplate = (template: GameStarterTemplate) => {
    const mode: BuildMode = template.runtime === 'threejs-3d' ? 'threejs-3d' : 'arcade-2d';
    handleOpenStudioWithPrompt(template.prompt, mode);
  };

  const handleOpenProject = (project: BuilderProject) => {
    handleOpenStudioWithPrompt(
      project.description || `Lanjutkan pengembangan proyek "${project.name}".`,
      inferBuildModeFromPrompt(`${project.name} ${project.description || ''}`)
    );
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== projectId);
      saveProjects(next);
      return next;
    });
  };

  const handleSelectAssetForPrompt = (model: Model3DItem) => {
    setStudioCode('');
    setStudioPrompt(
      `Integrasikan model 3D "${model.name}" (${model.category}) dari catalog CC0 Free 3D Models ke dalam Three.js scene.`
    );
    setActiveTab('studio');
  };

  const isGuest = currentUser.uid.startsWith('guest_');
  const showStudioNavbar = activeTab !== 'home' && !legalSection;
  const viewKey = legalSection ? `legal_${legalSection}` : activeTab;
  const transitionClass =
    tabDirection === 'right'
      ? 'tab-transition-right'
      : tabDirection === 'left'
      ? 'tab-transition-left'
      : 'tab-transition-up';

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-slate-950 font-sans text-slate-100">
      {/* Studio Navigation (hidden on HomeView & LegalPage since they have their own NgeeVibe header) */}
      {showStudioNavbar && (
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          currentUser={currentUser}
          onOpenAuth={() => setShowAuthModal(true)}
          onLogout={handleLogout}
        />
      )}

      {/* Main View Area */}
      <main className="flex-1 w-full overflow-hidden relative">
        <div key={viewKey} className={`h-full w-full ${transitionClass}`}>
          {legalSection ? (
            <div className="h-full w-full overflow-y-auto">
              <LegalPage
                activeSection={legalSection}
                theme={theme}
                onSelectSection={(sec) => setLegalSection(sec)}
                onToggleTheme={handleToggleTheme}
                onBackHome={() => {
                  setTabDirection('left');
                  setLegalSection(null);
                  setActiveTabState('home');
                }}
              />
            </div>
          ) : (
            <>
              {/* TAB 1: PREVIOUS NGEEVIBE LANDING PAGE */}
              {activeTab === 'home' && (
                <div className="h-full w-full overflow-y-auto">
                  <HomeView
                    projects={projects}
                    theme={theme}
                    userProfile={isGuest ? null : currentUser}
                    creditBalance={isGuest ? null : { balance: currentUser.credits }}
                    onToggleTheme={handleToggleTheme}
                    onSignIn={() => setShowAuthModal(true)}
                    onOpenUserDashboard={() => setActiveTab('studio')}
                    onOpenAdminDashboard={() => setActiveTab('admin')}
                    onOpenPlayground={handleOpenPlayground}
                    onOpenLegal={(section) => {
                      setTabDirection('right');
                      setLegalSection(section);
                    }}
                    onStartFromPrompt={handleStartFromPrompt}
                    onOpenTemplate={handleOpenTemplate}
                    onOpenGameTemplate={handleOpenGameTemplate}
                    onOpenProject={handleOpenProject}
                    onDeleteProject={handleDeleteProject}
                  />
                </div>
              )}

              {/* TAB 2: FULLSCREEN WORKSPACE / STUDIO DUAL-PANE */}
              {activeTab === 'studio' && (
                <PlaygroundChat
                  userCredits={currentUser.credits}
                  onDeductCredits={handleDeductCredits}
                  onOpenAssetLibrary={() => setActiveTab('assets')}
                  initialPrompt={studioPrompt}
                  initialMode={studioMode}
                  initialCode={studioCode}
                />
              )}

              {/* TAB 3: Sandboxes Gallery & Runner */}
              {activeTab === 'sandboxes' && (
                <SandboxesView
                  onRunInPlayground={(code) => {
                    setStudioCode(code || '');
                    setStudioPrompt('');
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
            </>
          )}
        </div>
      </main>

      {/* Authentication Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSetUser={(profile) => {
            setCurrentUser(profile);
            setActiveTab('home');
          }}
        />
      )}
    </div>
  );
}

