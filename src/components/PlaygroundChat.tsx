import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Play,
  RotateCcw,
  Code,
  Eye,
  Smartphone,
  Tablet,
  Monitor,
  Sparkles,
  Download,
  Copy,
  Check,
  Maximize2,
  Box,
  Layers,
  Terminal,
  ChevronRight,
  Zap,
} from 'lucide-react';
import type { ChatMessage, BuildMode, SandboxRecord } from '../types';

interface PlaygroundChatProps {
  userCredits: number;
  onDeductCredits?: (amount: number) => void;
  onOpenAssetLibrary?: () => void;
  initialPrompt?: string;
  initialMode?: BuildMode;
}

const DEFAULT_3D_CODE = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>NgeeBuild 3D Sandbox</title>
  <style>
    * { margin:0; padding:0; box-sizing: border-box; }
    body { overflow: hidden; background: #07090e; font-family: system-ui, sans-serif; color: #fff; }
    #canvas-container { width: 100vw; height: 100vh; position: absolute; }
    .hud {
      position: absolute; top: 16px; left: 16px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(56, 189, 248, 0.3);
      padding: 12px 18px; border-radius: 12px;
      backdrop-filter: blur(10px);
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
    .hud h1 { font-size: 15px; font-weight: 700; color: #38bdf8; letter-spacing: 0.5px; }
    .hud p { font-size: 12px; color: #94a3b8; margin-top: 4px; }
    .controls-hint {
      position: absolute; bottom: 16px; left: 16px;
      background: rgba(15, 23, 42, 0.85);
      padding: 8px 14px; border-radius: 8px; font-size: 11px; color: #cbd5e1;
      border: 1px solid rgba(255,255,255,0.1);
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://esm.sh/three@0.174.0",
        "three/addons/": "https://esm.sh/three@0.174.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="canvas-container"></div>
  <div class="hud">
    <h1>⚔️ NGEEBUILD 3D PLAYGROUND</h1>
    <p>Scene aktif: Three.js r174 • Standard PBR Pipeline</p>
  </div>
  <div class="controls-hint">🎮 Drag mouse untuk rotasi • Scroll untuk zoom • Klik objek untuk animasi</div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07090e, 0.02);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 4, 8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.05;

    // Pencahayaan
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0x38bdf8, 2.8);
    sunLight.position.set(12, 20, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    const rimLight = new THREE.PointLight(0xa855f7, 3, 20);
    rimLight.position.set(-6, 4, -4);
    scene.add(rimLight);

    // Floor Grid & Reflective Ground
    const grid = new THREE.GridHelper(50, 50, 0x38bdf8, 0x1e293b);
    grid.position.y = 0;
    scene.add(grid);

    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.8, metalness: 0.2 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Central Hero Artifact / Crystal
    const group = new THREE.Group();
    const crystalGeo = new THREE.OctahedronGeometry(1.6, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.15,
      metalness: 0.85,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.y = 2.2;
    crystal.castShadow = true;
    group.add(crystal);

    // Orbiting Satellites
    const satellites = [];
    const colors = [0x38bdf8, 0x818cf8, 0xc084fc, 0x34d399];
    for (let i = 0; i < 4; i++) {
      const satGeo = new THREE.DodecahedronGeometry(0.35);
      const satMat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.2, metalness: 0.7 });
      const sat = new THREE.Mesh(satGeo, satMat);
      sat.castShadow = true;
      group.add(sat);
      satellites.push({ mesh: sat, speed: 0.8 + i * 0.3, radius: 2.8 + i * 0.4, angle: (i * Math.PI) / 2 });
    }
    scene.add(group);

    // Particle field
    const pCount = 300;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount * 3; i += 3) {
      pPos[i] = (Math.random() - 0.5) * 30;
      pPos[i+1] = Math.random() * 12;
      pPos[i+2] = (Math.random() - 0.5) * 30;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.08, color: 0x38bdf8, transparent: true, opacity: 0.6 });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Animation Loop
    let clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      crystal.rotation.y = elapsed * 0.5;
      crystal.rotation.x = Math.sin(elapsed * 0.8) * 0.2;
      crystal.position.y = 2.2 + Math.sin(elapsed * 1.5) * 0.25;

      satellites.forEach((s) => {
        s.angle += 0.015 * s.speed;
        s.mesh.position.x = Math.cos(s.angle) * s.radius;
        s.mesh.position.z = Math.sin(s.angle) * s.radius;
        s.mesh.position.y = 2.2 + Math.sin(elapsed * 2 + s.radius) * 0.6;
        s.mesh.rotation.y += 0.02;
      });

      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  </script>
</body>
</html>`;

export default function PlaygroundChat({
  userCredits,
  onDeductCredits,
  onOpenAssetLibrary,
  initialPrompt,
  initialMode,
}: PlaygroundChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Selamat datang di **NgeeBuild Playground Chat**! 🚀
Saya siap membantu Anda membuat, mengedit, dan menguji aplikasi web, game 3D Three.js, game 2D arcade, atau integrasi 3D Asset Library secara live.

Silakan pilih template di bawah atau ketik ide Anda langsung!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState(initialPrompt || '');
  const [isLoading, setIsLoading] = useState(false);
  const [targetMode, setTargetMode] = useState<BuildMode>(initialMode || 'threejs-3d');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash');
  const [liveCode, setLiveCode] = useState<string>(DEFAULT_3D_CODE);
  const [activeRightTab, setActiveRightTab] = useState<'preview' | 'code' | 'sandboxes' | 'console'>('preview');
  const [viewportSize, setViewportSize] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [sandboxes, setSandboxes] = useState<SandboxRecord[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<string[]>([
    '[NgeeBuild Runtime] Environment initialized: Node 22 + React 19 + Three.js r174',
    '[NgeeBuild Preview] Standalone runner ready.',
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Load existing sandboxes on mount
  useEffect(() => {
    fetch('/api/sandboxes')
      .then((r) => r.json())
      .then((data) => {
        if (data.sandboxes) {
          setSandboxes(data.sandboxes);
        }
      })
      .catch((err) => console.warn('Could not load sandboxes list:', err));
  }, []);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Update iframe preview when liveCode changes
  useEffect(() => {
    if (iframeRef.current && activeRightTab === 'preview') {
      const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(liveCode);
        doc.close();
      }
    }
  }, [liveCode, activeRightTab]);

  const handleSendPrompt = async (overridePrompt?: string) => {
    const textToSend = overridePrompt || inputPrompt;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');
    setIsLoading(true);
    setConsoleLogs((prev) => [...prev, `[AI Studio] Generating build for: "${textToSend.slice(0, 40)}..."`]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg],
          targetMode,
        }),
      });

      const data = await res.json();
      const reply = data.reply || 'Berhasil diproses.';

      // Extract code block if present
      const codeMatch = reply.match(/```(?:html|javascript|tsx|ts)?\n([\s\S]*?)```/);
      let extractedCode = '';
      if (codeMatch && codeMatch[1]) {
        extractedCode = codeMatch[1].trim();
        setLiveCode(extractedCode);
        setActiveRightTab('preview');
        setConsoleLogs((prev) => [...prev, `[Build Compiler] Extracted live runnable code (${extractedCode.length} bytes)`]);
      }

      const botMsg: ChatMessage = {
        id: String(Date.now() + 1),
        role: 'assistant',
        content: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        codeSnippet: extractedCode || undefined,
      };

      setMessages((prev) => [...prev, botMsg]);
      if (onDeductCredits) onDeductCredits(10);
    } catch (err: any) {
      console.error('Chat error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          role: 'assistant',
          content: 'Terjadi kendala saat menghubungkan ke AI Gateway. Namun editor sandbox tetap dapat dijalankan secara mandiri.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setConsoleLogs((prev) => [...prev, `[Error] ${err.message || 'Network error'}`]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(liveCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([liveCode], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ngeebuild-project-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadSandbox = async (sandbox: SandboxRecord) => {
    try {
      setConsoleLogs((prev) => [...prev, `[Sandbox Loader] Loading ${sandbox.title}...`]);
      const res = await fetch(`/api/sandboxes/${sandbox.dirId}/${sandbox.subId}`);
      const data = await res.json();
      if (data.files && data.files['index.html']) {
        // Build standalone bundle
        let html = data.files['index.html'];
        // Check if there is App.tsx or engine files to bundle or embed
        if (data.files['src/App.tsx'] || data.files['src/index.css']) {
          const css = data.files['src/index.css'] || '';
          const appCode = data.files['src/App.tsx'] || '';
          const engineCode = data.files['src/game/engine2d.ts'] || data.files['src/game/engine3d.ts'] || '';

          // If standard sandbox HTML is minimal, wrap with runtime shim
          if (!html.includes('<canvas') && !html.includes('id="root"')) {
            html = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>${css}</style></head><body><div id="root"></div></body></html>`;
          }
        }
        setLiveCode(html);
        setActiveRightTab('preview');
        setConsoleLogs((prev) => [...prev, `[Sandbox Loader] Successfully activated ${sandbox.title}!`]);
      }
    } catch (err) {
      console.error('Failed to load sandbox:', err);
    }
  };

  const promptSuggestions = [
    { title: '🎮 3D Open World Scene', prompt: 'Buat scene Three.js 3D open world dengan kontrol karakter WASD, terrain grid hijau lembut, pohon-pohon prosedural, dan bayangan realistis.' },
    { title: '🏎️ 3D Arcade Racer', prompt: 'Buat game mobil 3D Three.js dengan kontrol steer A/D atau panah, jalan raya neon synthwave tak terbatas, dan koin mengapung.' },
    { title: '🪙 2D Platformer Jump', prompt: 'Buat game 2D Canvas platformer bergaya retro dengan gravitasi halus, double jump, dan koin emas yang berputar.' },
    { title: '🧊 Asset Library Loader', prompt: 'Bantu integrasikan model GLB karakter 3D dari catalog CC0 Free 3D Models ke dalam scene Three.js lengkap dengan OrbitControls.' },
  ];

  return (
    <div className="flex h-[calc(100vh-64px)] w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* LEFT PANE: AI Chat & Prompting */}
      <div className="flex flex-col w-full md:w-[480px] lg:w-[520px] border-r border-slate-800 bg-slate-950/80 backdrop-blur-sm shrink-0">
        {/* Chat Control Toolbar */}
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between bg-slate-900/40">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-slate-300">Playground Chat</span>
            <span className="text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-2 py-0.5 rounded-full font-mono">
              v1.0
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Model Selector */}
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="text-xs bg-slate-800 border border-slate-700 text-slate-200 rounded-md px-2 py-1 outline-none focus:border-sky-500 transition-colors cursor-pointer"
            >
              <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
              <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
              <option value="deepseek-v3">DeepSeek V3</option>
              <option value="claude-3.5">Claude 3.5 Sonnet</option>
            </select>

            {/* Target Mode */}
            <select
              value={targetMode}
              onChange={(e) => setTargetMode(e.target.value as BuildMode)}
              className="text-xs bg-slate-800 border border-slate-700 text-sky-400 rounded-md px-2 py-1 outline-none focus:border-sky-500 font-medium cursor-pointer"
            >
              <option value="threejs-3d">Three.js 3D</option>
              <option value="arcade-2d">Arcade 2D</option>
              <option value="react-web">React Web</option>
              <option value="landing-page">Landing Page</option>
            </select>
          </div>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-1.5 mb-1 px-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {msg.role === 'user' ? 'Anda' : 'NgeeBuild AI'}
                </span>
                <span className="text-[10px] text-slate-500">{msg.timestamp}</span>
              </div>

              <div
                className={`max-w-[92%] p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-sky-600 text-white rounded-tr-none shadow-lg shadow-sky-600/10'
                    : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none shadow-md shadow-black/20'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {msg.codeSnippet && (
                  <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-sky-400 font-mono">Kode ter-kompilasi ({msg.codeSnippet.length} bytes)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveCode(msg.codeSnippet!);
                        setActiveRightTab('preview');
                      }}
                      className="flex items-center gap-1 text-[11px] bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 px-2.5 py-1 rounded-md transition-colors font-medium"
                    >
                      <Play className="w-3 h-3" />
                      Jalankan di Preview
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 p-3 bg-slate-900/60 border border-slate-800 rounded-xl text-xs text-sky-400 animate-pulse">
              <Sparkles className="w-4 h-4 animate-spin" />
              <span>NgeeBuild Engine sedang merancang dan mengompilasi kode...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion Chips */}
        <div className="px-3 pt-2 pb-1 border-t border-slate-800/60 bg-slate-950/90 flex gap-2 overflow-x-auto no-scrollbar">
          {promptSuggestions.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSendPrompt(item.prompt)}
              className="text-[11px] shrink-0 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700 px-2.5 py-1 rounded-full transition-all flex items-center gap-1 cursor-pointer"
            >
              <span>{item.title}</span>
              <ChevronRight className="w-3 h-3 text-slate-500" />
            </button>
          ))}
        </div>

        {/* Prompt Input Box */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/40">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendPrompt();
            }}
            className="flex items-end gap-2 bg-slate-900 border border-slate-800 focus-within:border-sky-500/80 rounded-xl p-2 transition-all shadow-inner"
          >
            <textarea
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendPrompt();
                }
              }}
              placeholder="Instruksikan game 3D/2D, ubah scene, atau tambahkan fitur..."
              rows={2}
              className="w-full resize-none bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none p-1"
            />
            <div className="flex items-center gap-1.5 pb-0.5">
              {onOpenAssetLibrary && (
                <button
                  type="button"
                  onClick={onOpenAssetLibrary}
                  title="Sisipkan Model 3D"
                  className="p-2 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Box className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={isLoading || !inputPrompt.trim()}
                className="p-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:hover:bg-sky-500 text-slate-950 font-semibold rounded-lg transition-all shadow-md shadow-sky-500/20 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
          <div className="flex items-center justify-between mt-2 px-1 text-[11px] text-slate-500">
            <span>Tekan <kbd className="bg-slate-800 px-1 py-0.5 rounded text-[10px] text-slate-400">Enter</kbd> untuk kirim</span>
            <span className="flex items-center gap-1 text-sky-400">
              <Zap className="w-3 h-3" />
              Kredit: {userCredits} pts
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT PANE: Live Interactive Preview Workspace */}
      <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden">
        {/* Workspace Top Toolbar */}
        <div className="h-12 border-b border-slate-800 px-4 flex items-center justify-between bg-slate-900/60 shrink-0">
          {/* View Mode Tabs */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveRightTab('preview')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer ${
                activeRightTab === 'preview'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Live Preview
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('code')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer ${
                activeRightTab === 'code'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              Code
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('sandboxes')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer ${
                activeRightTab === 'sandboxes'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Sandboxes ({sandboxes.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('console')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer ${
                activeRightTab === 'console'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Console
            </button>
          </div>

          {/* Viewport size switcher & actions */}
          <div className="flex items-center gap-2">
            {activeRightTab === 'preview' && (
              <div className="hidden sm:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setViewportSize('desktop')}
                  title="Desktop View"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewportSize === 'desktop' ? 'bg-slate-800 text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewportSize('tablet')}
                  title="Tablet View (768px)"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewportSize === 'tablet' ? 'bg-slate-800 text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewportSize('mobile')}
                  title="Mobile View (375px)"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewportSize === 'mobile' ? 'bg-slate-800 text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (iframeRef.current) {
                  const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
                  if (doc) {
                    doc.open();
                    doc.write(liveCode);
                    doc.close();
                  }
                }
                setConsoleLogs((prev) => [...prev, `[Preview] Re-rendered at ${new Date().toLocaleTimeString()}`]);
              }}
              title="Reload Preview"
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy Code"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCode}
              title="Download standalone HTML"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 text-xs rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor</span>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 relative overflow-hidden bg-slate-950 flex items-center justify-center">
          {/* TAB 1: Live Preview */}
          {activeRightTab === 'preview' && (
            <div
              className={`h-full transition-all duration-300 flex items-center justify-center ${
                viewportSize === 'desktop'
                  ? 'w-full'
                  : viewportSize === 'tablet'
                  ? 'w-[768px] max-w-full border-x border-slate-800 shadow-2xl'
                  : 'w-[375px] max-w-full border-x border-slate-800 shadow-2xl'
              }`}
            >
              <iframe
                ref={iframeRef}
                title="NgeeBuild Sandbox Runner"
                sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
                className="w-full h-full border-0 bg-[#07090e]"
              />
            </div>
          )}

          {/* TAB 2: Code View */}
          {activeRightTab === 'code' && (
            <div className="w-full h-full flex flex-col bg-slate-900/90 text-slate-200 font-mono text-xs overflow-auto">
              <div className="px-4 py-2 border-b border-slate-800 flex justify-between items-center text-slate-400 bg-slate-950/60">
                <span>index.html (Three.js / Canvas Live Document)</span>
                <span>{liveCode.split('\n').length} baris</span>
              </div>
              <textarea
                value={liveCode}
                onChange={(e) => setLiveCode(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full p-4 bg-transparent resize-none outline-none font-mono text-xs leading-relaxed text-sky-200/90 selection:bg-sky-500/30"
              />
            </div>
          )}

          {/* TAB 3: Pre-built Sandboxes Explorer */}
          {activeRightTab === 'sandboxes' && (
            <div className="w-full h-full p-6 overflow-y-auto">
              <div className="max-w-4xl mx-auto space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-sky-400" />
                    Katalog Sandbox Bawaan NgeeBuild
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Pilih salah satu sandbox untuk dimuat langsung ke runner tanpa menunggu kompilasi AI.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sandboxes.slice(0, 12).map((sb) => (
                    <div
                      key={sb.id}
                      className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 transition-all flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-mono uppercase font-semibold ${
                              sb.type === '3d'
                                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                                : sb.type === '2d'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                            }`}
                          >
                            {sb.type}
                          </span>
                          <span className="text-[10px] text-slate-500">{sb.dirId.slice(0, 8)}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-200 group-hover:text-sky-400 transition-colors">
                          {sb.title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Folder: <code className="text-slate-500 text-[11px]">{sb.subId}</code>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLoadSandbox(sb)}
                        className="mt-4 flex items-center justify-center gap-1.5 w-full py-2 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-lg transition-all cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Jalankan di Preview
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Console Output */}
          {activeRightTab === 'console' && (
            <div className="w-full h-full p-4 bg-slate-950 font-mono text-xs overflow-y-auto space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-slate-400">
                <span>System & Runtime Logs</span>
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="text-[11px] text-slate-500 hover:text-slate-300"
                >
                  Clear Logs
                </button>
              </div>
              {consoleLogs.map((log, i) => (
                <div key={i} className="text-slate-400 flex items-start gap-2">
                  <span className="text-slate-600 select-none">&gt;</span>
                  <span className={log.includes('[Error]') ? 'text-rose-400' : log.includes('[Build') ? 'text-emerald-400' : 'text-slate-300'}>
                    {log}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
