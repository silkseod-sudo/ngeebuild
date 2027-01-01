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
  Box,
  Layers,
  Terminal,
  ChevronRight,
  Zap,
  MessageSquare,
  Square,
  ImagePlus,
} from 'lucide-react';
import type { ChatMessage, BuildMode, PhotoEditState, SandboxRecord } from '../types';
import { loadRuntimeConfig, streamChatRequest } from '../utils/streamClient';
import {
  DEFAULT_PHOTO_STATE,
  createSamplePhotoDataUrl,
  isLikelyPhotoEditCommand,
  parsePhotoCommand,
} from '../utils/photoCommandParser';
import PhotoEditorPanel from './PhotoEditorPanel';
import QuickPromptPresets from './QuickPromptPresets';
import type { QuickPromptPreset } from '../utils/quickPromptPresets';

interface PlaygroundChatProps {
  userCredits: number;
  onDeductCredits?: (amount: number) => void;
  onOpenAssetLibrary?: () => void;
  initialPrompt?: string;
  initialMode?: BuildMode;
  initialCode?: string;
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
    <p>Scene aktif: Three.js r174 • Pipa Material PBR</p>
  </div>
  <div class="controls-hint">🎮 Geser mouse untuk rotasi • Scroll untuk zoom • Berjalan dengan WASD / Panah</div>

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

    // Grid Lantai & Refleksi
    const grid = new THREE.GridHelper(50, 50, 0x38bdf8, 0x1e293b);
    grid.position.y = 0;
    scene.add(grid);

    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.8, metalness: 0.2 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Artefak Kristal Tengah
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

    // Satelit Mengorbit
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

    // Partikel mengambang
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

    // Loop Animasi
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
  initialCode,
}: PlaygroundChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Selamat datang di **Studio Playground NgeeBuild**! 🚀
Saya siap membantu Anda merancang, mengedit, dan menguji aplikasi web, game 3D Three.js, game 2D arkade, serta integrasi pustaka aset 3D secara langsung.

Silakan pilih templat cepat atau ketik instruksi spesifik Anda di bawah!`,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState(initialPrompt || '');
  const [isLoading, setIsLoading] = useState(false);
  const [targetMode, setTargetMode] = useState<BuildMode>(initialMode || 'threejs-3d');
  const [selectedModel, setSelectedModel] = useState(() => loadRuntimeConfig().defaultModel);
  const [streamBytes, setStreamBytes] = useState(0);
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [liveCode, setLiveCode] = useState<string>(() =>
    initialCode && initialCode.trim() ? initialCode : DEFAULT_3D_CODE
  );
  const [activeRightTab, setActiveRightTab] = useState<'preview' | 'code' | 'photo' | 'sandboxes' | 'console'>(
    initialMode === 'photo-edit' ? 'photo' : initialCode && !/<!doctype|<html/i.test(initialCode) ? 'code' : 'preview'
  );
  const [viewportSize, setViewportSize] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [sandboxes, setSandboxes] = useState<SandboxRecord[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<string[]>([
    '[Runtime NgeeBuild] Lingkungan siap: Node 22 + React 19 + Three.js r174',
    '[Streaming SSE] Mode tanpa potong aktif (hingga 65.536 token / 10 menit).',
  ]);

  // Mobile segmented toggle: 'chat', 'preview', or 'photo'
  const [mobileTab, setMobileTab] = useState<'chat' | 'preview' | 'photo'>(
    initialMode === 'photo-edit' ? 'photo' : 'chat'
  );

  // Photo Editor & Bankai state
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [photoHistory, setPhotoHistory] = useState<PhotoEditState[]>([DEFAULT_PHOTO_STATE]);
  const [photoHistoryIdx, setPhotoHistoryIdx] = useState(0);
  const photoEditState = photoHistory[photoHistoryIdx] || DEFAULT_PHOTO_STATE;
  const [bankaiStatus, setBankaiStatus] = useState<{ configured: boolean; defaultModel: string }>({
    configured: false,
    defaultModel: 'gpt-image-1',
  });
  const [isBankaiBusy, setIsBankaiBusy] = useState(false);
  const [bankaiError, setBankaiError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const chatPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Load existing sandboxes and Bankai status on mount
  useEffect(() => {
    fetch('/api/sandboxes')
      .then((r) => r.json())
      .then((data) => {
        if (data.sandboxes) {
          setSandboxes(data.sandboxes);
        }
      })
      .catch((err) => console.warn('Gagal memuat daftar sandbox:', err));

    fetch('/api/bankai/status')
      .then((r) => r.json())
      .then((data) => {
        setBankaiStatus({
          configured: Boolean(data.configured),
          defaultModel: typeof data.defaultModel === 'string' && data.defaultModel ? data.defaultModel : 'gpt-image-1',
        });
        if (data.configured) {
          setConsoleLogs((prev) => [...prev, `[Bankai] Gateway edit foto aktif (model default: ${data.defaultModel || 'gpt-image-1'}).`]);
        }
      })
      .catch(() => {
        // Leave configured false if unreachable
      });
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
  }, [liveCode, activeRightTab, mobileTab]);

  const handleStopStream = () => {
    abortControllerRef.current?.abort();
  };

  const handlePhotoStateChange = (next: PhotoEditState, pushHistory = true) => {
    if (pushHistory) {
      setPhotoHistory((prev) => {
        const sliced = prev.slice(0, photoHistoryIdx + 1);
        return [...sliced, next];
      });
      setPhotoHistoryIdx((idx) => idx + 1);
    } else {
      setPhotoHistory((prev) => {
        const copy = [...prev];
        copy[photoHistoryIdx] = next;
        return copy;
      });
    }
  };

  const handlePhotoUndo = () => {
    setPhotoHistoryIdx((idx) => Math.max(0, idx - 1));
  };

  const handlePhotoRedo = () => {
    setPhotoHistoryIdx((idx) => Math.min(photoHistory.length - 1, idx + 1));
  };

  const handlePhotoReset = () => {
    setPhotoHistory([DEFAULT_PHOTO_STATE]);
    setPhotoHistoryIdx(0);
    setBankaiError(null);
  };

  const handleSelectPhotoSrc = (src: string, fileName?: string) => {
    setPhotoSrc(src);
    setPhotoHistory([DEFAULT_PHOTO_STATE]);
    setPhotoHistoryIdx(0);
    setBankaiError(null);
    setTargetMode('photo-edit');
    setActiveRightTab('photo');
    setMobileTab('photo');
    setConsoleLogs((prev) => [
      ...prev,
      `[Editor Foto] Foto dimuat${fileName ? `: ${fileName}` : ''}. Siap diedit dengan Bankai atau alat Canvas.`,
    ]);
    setMessages((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        role: 'user',
        content: `Mengunggah foto${fileName ? ` **${fileName}**` : ''} untuk diedit.`,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        imageUrl: src,
      },
    ]);
  };

  const handleRunBankaiEdit = async (
    prompt: string,
    sourceDataUrl: string,
    model = bankaiStatus.defaultModel,
    size = 'auto'
  ) => {
    setIsBankaiBusy(true);
    setBankaiError(null);
    setConsoleLogs((prev) => [...prev, `[Bankai] Mengirim foto & prompt ke /api/bankai/images/edit (${model})...`]);
    try {
      const res = await fetch('/api/bankai/images/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: sourceDataUrl,
          prompt,
          model,
          size,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data?.message || data?.error || `Bankai mengembalikan status HTTP ${res.status}.`;
        setBankaiError(errMsg);
        setConsoleLogs((prev) => [...prev, `[Kesalahan Bankai] ${errMsg}`]);
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 2),
            role: 'assistant',
            content: `⚠️ **Edit foto via Bankai belum dapat diproses:**\n${errMsg}`,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        return;
      }

      if (typeof data.imageUrl === 'string' && data.imageUrl) {
        setPhotoSrc(data.imageUrl);
        setPhotoHistory([DEFAULT_PHOTO_STATE]);
        setPhotoHistoryIdx(0);
        setActiveRightTab('photo');
        setMobileTab('photo');
        setConsoleLogs((prev) => [
          ...prev,
          `[Bankai] Foto berhasil diedit menggunakan model ${data.model || model}.`,
        ]);
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 2),
            role: 'assistant',
            content: `✨ **Bankai** selesai mengedit foto Anda berdasarkan instruksi: *"${prompt}"*`,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            imageUrl: data.imageUrl,
          },
        ]);
        if (onDeductCredits) onDeductCredits(25);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Gagal terhubung ke endpoint Bankai.';
      setBankaiError(errMsg);
      setConsoleLogs((prev) => [...prev, `[Kesalahan Bankai] ${errMsg}`]);
    } finally {
      setIsBankaiBusy(false);
    }
  };

  const handleSendPrompt = async (overridePrompt?: string, overrideMode?: BuildMode) => {
    const textToSend = overridePrompt || inputPrompt;
    const effectiveMode = overrideMode || targetMode;
    if (!textToSend.trim() || isLoading || isBankaiBusy) return;

    if (overrideMode && overrideMode !== targetMode) {
      setTargetMode(overrideMode);
    }

    // Route photo editing instructions in photo-edit mode
    if (effectiveMode === 'photo-edit' || (activeRightTab === 'photo' && photoSrc && isLikelyPhotoEditCommand(textToSend))) {
      const activeImage = photoSrc || createSamplePhotoDataUrl('sunset');
      if (!photoSrc) {
        setPhotoSrc(activeImage);
      }
      setInputPrompt('');
      setActiveRightTab('photo');
      setMobileTab('photo');
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          role: 'user',
          content: textToSend,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);

      // Use Bankai gateway when configured
      if (bankaiStatus.configured) {
        await handleRunBankaiEdit(textToSend, activeImage, bankaiStatus.defaultModel, 'auto');
        return;
      }

      // Otherwise apply instant Canvas edit if recognized, and clearly note how to enable Bankai
      const parsed = parsePhotoCommand(textToSend, photoEditState);
      if (parsed.matched) {
        handlePhotoStateChange(parsed.nextState, true);
        setConsoleLogs((prev) => [...prev, `[Editor Foto] ${parsed.changes.join(' • ')}`]);
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: 'assistant',
            content: `✅ Perubahan langsung diterapkan di Editor Foto:\n- ${parsed.changes.join('\n- ')}\n\n💡 Untuk edit AI generatif via **Bankai**, tambahkan \`BANKAI_API_KEY\` dan \`BANKAI_BASE_URL\` di **Settings > Secrets**.`,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: 'assistant',
            content: `⚠️ Gateway **Bankai** belum dikonfigurasi di server. Tambahkan \`BANKAI_API_KEY\` dan \`BANKAI_BASE_URL\` di panel **Settings > Secrets** untuk menjalankan edit foto AI ini lewat Bankai.\n\nSementara itu Anda tetap bisa menulis perintah cepat seperti *"ubah jadi hitam putih dramatis"*, *"lebih terang 20%"*, *"putar kanan"*, *"potong 1:1"*, atau memakai slider di tab **Editor Foto**.`,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
      return;
    }

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };

    const botMsgId = String(Date.now() + 1);
    const botTimestamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const historyToSend = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: botMsgId,
        role: 'assistant',
        content: '',
        timestamp: botTimestamp,
      },
    ]);
    setInputPrompt('');
    setIsLoading(true);
    setStreamBytes(0);
    setStreamElapsedSec(0);
    setConsoleLogs((prev) => [
      ...prev,
      `[Streaming AI] Memulai kompilasi untuk: "${textToSend.slice(0, 48)}..."`,
    ]);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const startedAt = Date.now();
    const elapsedTimer = window.setInterval(() => {
      setStreamElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    try {
      let lastPaint = 0;
      const result = await streamChatRequest({
        messages: historyToSend,
        targetMode: effectiveMode,
        model: selectedModel,
        signal: controller.signal,
        onStatus: (status) => {
          setConsoleLogs((prev) => [
            ...prev,
            `[Streaming AI] Terhubung (${status.model || selectedModel}, batas ${status.maxOutputTokens?.toLocaleString('id-ID') || '65.536'} token, timeout ${Math.round((status.timeoutMs || 600000) / 1000)}d)`,
          ]);
        },
        onChunk: (accumulatedText, bytes) => {
          setStreamBytes(bytes);
          const now = Date.now();
          if (now - lastPaint > 60) {
            lastPaint = now;
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, content: accumulatedText } : m))
            );
          }
        },
      });

      const reply = result.reply;
      // Extract complete code block if present
      const codeMatch = reply.match(/```(?:html|javascript|tsx|ts)?\n([\s\S]*?)```/);
      let extractedCode = '';
      if (codeMatch && codeMatch[1]) {
        extractedCode = codeMatch[1].trim();
        setLiveCode(extractedCode);
        setActiveRightTab('preview');
        setMobileTab('preview');
        setConsoleLogs((prev) => [
          ...prev,
          `[Kompilator] Berhasil mengekstrak kode runtime (${extractedCode.length.toLocaleString('id-ID')} bita) tanpa terpotong.`,
        ]);
      }

      if (result.warning) {
        setConsoleLogs((prev) => [...prev, `[Peringatan] ${result.warning}`]);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                content: reply,
                codeSnippet: extractedCode || undefined,
              }
            : m
        )
      );
      if (onDeductCredits) onDeductCredits(10);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setConsoleLogs((prev) => [...prev, '[Streaming AI] Dihentikan oleh pengguna.']);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId && !m.content
              ? { ...m, content: 'Proses kompilasi dihentikan oleh pengguna.' }
              : m
          )
        );
      } else {
        console.error('Chat streaming error:', err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  content:
                    err?.message ||
                    'Terjadi kendala saat menghubungkan ke gateway AI. Editor dan pratinjau sandbox tetap dapat dijalankan.',
                }
              : m
          )
        );
        setConsoleLogs((prev) => [...prev, `[Kesalahan] ${err?.message || 'Jaringan tidak merespon'}`]);
      }
    } finally {
      window.clearInterval(elapsedTimer);
      abortControllerRef.current = null;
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
    a.download = `ngeebuild-proyek-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadSandbox = async (sandbox: SandboxRecord) => {
    try {
      setConsoleLogs((prev) => [...prev, `[Pemuat Sandbox] Memuat ${sandbox.title}...`]);
      const res = await fetch(`/api/sandboxes/${sandbox.dirId}/${sandbox.subId}`);
      const data = await res.json();
      if (data.files && data.files['index.html']) {
        let html = data.files['index.html'];
        if (data.files['src/App.tsx'] || data.files['src/index.css']) {
          const css = data.files['src/index.css'] || '';
          if (!html.includes('<canvas') && !html.includes('id="root"')) {
            html = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>${css}</style></head><body><div id="root"></div></body></html>`;
          }
        }
        setLiveCode(html);
        setActiveRightTab('preview');
        setMobileTab('preview');
        setConsoleLogs((prev) => [...prev, `[Pemuat Sandbox] Berhasil mengaktifkan ${sandbox.title}!`]);
      }
    } catch (err) {
      console.error('Gagal memuat sandbox:', err);
    }
  };

  const promptSuggestions =
    targetMode === 'photo-edit'
      ? [
          { title: '🖤 Hitam Putih Dramatis', prompt: 'Ubah foto jadi hitam putih dramatis dengan vignette' },
          { title: '🌆 Cyberpunk Neon', prompt: 'Terapkan efek cyberpunk neon pada foto' },
          { title: '🌅 Hangat Sinematik', prompt: 'Buat foto lebih hangat dan sinematik' },
          { title: '📐 Potong 1:1', prompt: 'Potong rasio foto ke 1:1 dan tambah kontras' },
        ]
      : [
          { title: '🎮 Dunia 3D Terbuka', prompt: 'Buat scene Three.js 3D open world dengan kontrol karakter WASD, terrain grid hijau lembut, pohon-pohon prosedural, dan bayangan realistis.' },
          { title: '🏎️ Balap 3D Synthwave', prompt: 'Buat game mobil 3D Three.js dengan kontrol steer A/D atau panah, jalan raya neon synthwave tak terbatas, dan koin mengapung.' },
          { title: '🪙 Lompat Arkade 2D', prompt: 'Buat game 2D Canvas platformer bergaya retro dengan gravitasi halus, double jump, dan koin emas yang berputar.' },
          { title: '🖼️ Edit Foto Bankai', prompt: 'Ubah foto jadi sinematik hangat dengan vignette' },
        ];

  return (
    <div className="flex flex-col md:flex-row h-[calc(100dvh-64px)] w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Hidden photo upload input for direct chat attachment */}
      <input
        ref={chatPhotoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                handleSelectPhotoSrc(reader.result, file.name);
              }
            };
            reader.readAsDataURL(file);
          }
          e.target.value = '';
        }}
      />

      {/* MOBILE SEGMENTED CONTROL BAR (HANYA TAMPIL DI LAYAR PONSEL < 768px) */}
      <div className="md:hidden flex items-center justify-around bg-slate-900 border-b border-slate-800 p-1.5 gap-1 shrink-0 z-30">
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-semibold rounded-lg flex-1 transition-all ${
            mobileTab === 'chat'
              ? 'bg-sky-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Obrolan</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveRightTab('preview');
            setMobileTab('preview');
          }}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-semibold rounded-lg flex-1 transition-all ${
            mobileTab === 'preview'
              ? 'bg-sky-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Pratinjau</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTargetMode('photo-edit');
            setActiveRightTab('photo');
            setMobileTab('photo');
          }}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 text-xs font-semibold rounded-lg flex-1 transition-all ${
            mobileTab === 'photo'
              ? 'bg-sky-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>Foto</span>
        </button>
      </div>

      {/* PANEL KIRI: Obrolan AI & Prompting (Mobile: tampil saat mobileTab === 'chat'; Desktop: selalu tampil di sisi kiri) */}
      <div
        className={`${
          mobileTab === 'chat' ? 'flex' : 'hidden md:flex'
        } flex-col w-full md:w-[460px] lg:w-[500px] border-r border-slate-800 bg-slate-950/80 backdrop-blur-sm shrink-0 h-full overflow-hidden`}
      >
        {/* Bilah Toolbar Obrolan */}
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-800/80 flex items-center justify-between bg-slate-900/40">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-slate-300">Ruang Obrolan</span>
            <span className="text-[10px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.2 rounded font-mono">
              v1.0
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Pemilih Model AI */}
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="text-xs bg-slate-800 border border-slate-700 text-slate-200 rounded-md px-2 py-1 outline-none focus:border-sky-500 transition-colors cursor-pointer"
            >
              <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
            </select>

            {/* Pemilih Target Mode */}
            <select
              value={targetMode}
              onChange={(e) => {
                const mode = e.target.value as BuildMode;
                setTargetMode(mode);
                if (mode === 'photo-edit') {
                  setActiveRightTab('photo');
                  setMobileTab('photo');
                }
              }}
              className="text-xs bg-slate-800 border border-slate-700 text-sky-400 rounded-md px-2 py-1 outline-none focus:border-sky-500 font-medium cursor-pointer"
            >
              <option value="threejs-3d">🎮 Game 3D</option>
              <option value="arcade-2d">🕹️ Arkade 2D</option>
              <option value="photo-edit">🖼️ Edit Foto (Bankai)</option>
              <option value="react-web">🌐 Web App</option>
              <option value="landing-page">📄 Landing</option>
            </select>
          </div>
        </div>

        {/* Aliran Pesan Obrolan */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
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
                className={`max-w-[94%] p-3 sm:p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-sky-600 text-white rounded-tr-none shadow-lg shadow-sky-600/10'
                    : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none shadow-md shadow-black/20'
                }`}
              >
                {msg.imageUrl && (
                  <img
                    src={msg.imageUrl}
                    alt="Foto di obrolan"
                    onClick={() => {
                      setPhotoSrc(msg.imageUrl!);
                      setActiveRightTab('photo');
                      setMobileTab('photo');
                    }}
                    className="mb-2 max-h-56 w-auto rounded-xl border border-white/15 object-contain cursor-pointer hover:opacity-90 transition-opacity"
                  />
                )}
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {msg.codeSnippet && (
                  <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-sky-400 font-mono truncate">Kode ter-kompilasi ({msg.codeSnippet.length} bita)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveCode(msg.codeSnippet!);
                        setActiveRightTab('preview');
                        setMobileTab('preview');
                      }}
                      className="flex items-center gap-1 text-[11px] bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 px-2.5 py-1 rounded-md transition-colors font-medium shrink-0 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Jalankan</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center justify-between gap-2 p-3 bg-slate-900/70 border border-sky-500/30 rounded-xl text-xs text-sky-400">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 animate-spin shrink-0" />
                <span className="truncate">
                  Streaming aktif: {streamBytes.toLocaleString('id-ID')} bita diterima • {streamElapsedSec}d
                </span>
              </div>
              <button
                type="button"
                onClick={handleStopStream}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[11px] font-medium shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                <span>Hentikan</span>
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Section Preset Prompt Cepat di Atas Chat Bar */}
        <QuickPromptPresets
          variant="compact"
          activeMode={targetMode}
          disabled={isLoading || isBankaiBusy}
          onSelectPreset={(preset: QuickPromptPreset) => {
            setTargetMode(preset.mode);
            if (preset.mode === 'photo-edit') {
              setActiveRightTab('photo');
              setMobileTab('photo');
            }
            handleSendPrompt(preset.prompt, preset.mode);
          }}
        />

        {/* Kotak Masukan Pesan */}
        <div className="p-2.5 sm:p-3 border-t border-slate-800 bg-slate-900/40">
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
              placeholder={
                targetMode === 'photo-edit'
                  ? 'Perintahkan edit foto ke Bankai (atau ubah warna/potong/teks)...'
                  : 'Instruksikan game 3D/2D, ubah scene, atau unggah foto untuk diedit...'
              }
              rows={2}
              className="w-full resize-none bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none p-1 min-h-[44px]"
            />
            <div className="flex items-center gap-1 pb-0.5">
              <button
                type="button"
                onClick={() => chatPhotoInputRef.current?.click()}
                title="Unggah Foto untuk Diedit (Bankai / Editor Foto)"
                className="p-2 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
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
                disabled={isLoading || isBankaiBusy || !inputPrompt.trim()}
                className="p-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold rounded-lg transition-all shadow-md shadow-sky-500/20 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
          <div className="flex items-center justify-between mt-1.5 px-1 text-[11px] text-slate-500">
            <span>Tekan <kbd className="bg-slate-800 px-1 py-0.5 rounded text-[10px] text-slate-400">Enter</kbd> untuk kirim</span>
            <span className="flex items-center gap-1 text-sky-400">
              <Zap className="w-3 h-3 text-amber-400" />
              Sisa Poin: {userCredits > 9999 ? 'Tak Terbatas' : `${userCredits.toLocaleString()} pts`}
            </span>
          </div>
        </div>
      </div>

      {/* PANEL KANAN: Ruang Pratinjau Interaktif (Mobile: tampil saat mobileTab === 'preview'; Desktop: selalu tampil di sisi kanan) */}
      <div
        className={`${
          mobileTab === 'preview' || mobileTab === 'photo' ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col h-full bg-slate-950 overflow-hidden`}
      >
        {/* Bilah Atas Ruang Kerja */}
        <div className="h-12 border-b border-slate-800 px-3 sm:px-4 flex items-center justify-between bg-slate-900/60 shrink-0 gap-2">
          {/* Tab Pilihan Konten */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveRightTab('preview')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeRightTab === 'preview'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('photo')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeRightTab === 'photo'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Editor Foto</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('code')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeRightTab === 'code'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              <span>Kode</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('sandboxes')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeRightTab === 'sandboxes'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Sandbox ({sandboxes.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveRightTab('console')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs rounded-md font-medium transition-all cursor-pointer whitespace-nowrap ${
                activeRightTab === 'console'
                  ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Log</span>
            </button>
          </div>

          {/* Pengalih Ukuran Viewport & Tombol Tindakan */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {activeRightTab === 'preview' && (
              <div className="hidden lg:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setViewportSize('desktop')}
                  title="Tampilan Komputer (Desktop)"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewportSize === 'desktop' ? 'bg-slate-800 text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewportSize('tablet')}
                  title="Tampilan Tablet (768px)"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewportSize === 'tablet' ? 'bg-slate-800 text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewportSize('mobile')}
                  title="Tampilan Ponsel (375px)"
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
                setConsoleLogs((prev) => [...prev, `[Pratinjau] Dirender ulang pada ${new Date().toLocaleTimeString('id-ID')}`]);
              }}
              title="Muat Ulang Pratinjau"
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCopyCode}
              title="Salin Kode Sumber"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedCode ? 'Tersalin' : 'Salin'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCode}
              title="Unduh Berkas Proyek HTML"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 text-xs rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh</span>
            </button>
          </div>
        </div>

        {/* Area Konten Panel Kanan */}
        <div className="flex-1 relative overflow-hidden bg-slate-950 flex items-center justify-center">
          {/* TAB 1: Pratinjau Langsung */}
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
                title="Runner Pratinjau NgeeBuild"
                sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
                className="w-full h-full border-0 bg-[#07090e]"
              />
            </div>
          )}

          {/* TAB 1B: Editor Foto Interaktif + Bankai */}
          {activeRightTab === 'photo' && (
            <div className="w-full h-full">
              <PhotoEditorPanel
                imageSrc={photoSrc}
                onImageSrcChange={handleSelectPhotoSrc}
                editState={photoEditState}
                onChangeState={handlePhotoStateChange}
                canUndo={photoHistoryIdx > 0}
                canRedo={photoHistoryIdx < photoHistory.length - 1}
                onUndo={handlePhotoUndo}
                onRedo={handlePhotoRedo}
                onReset={handlePhotoReset}
                bankaiConfigured={bankaiStatus.configured}
                bankaiDefaultModel={bankaiStatus.defaultModel}
                isBankaiBusy={isBankaiBusy}
                bankaiError={bankaiError}
                onRunBankaiEdit={handleRunBankaiEdit}
                onSendSnapshotToChat={(url, note) => {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: String(Date.now()),
                      role: 'assistant',
                      content: `📸 ${note}`,
                      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                      imageUrl: url,
                    },
                  ]);
                  setMobileTab('chat');
                }}
              />
            </div>
          )}

          {/* TAB 2: Tampilan Kode */}
          {activeRightTab === 'code' && (
            <div className="w-full h-full flex flex-col bg-slate-900/90 text-slate-200 font-mono text-xs overflow-auto">
              <div className="px-4 py-2 border-b border-slate-800 flex justify-between items-center text-slate-400 bg-slate-950/60">
                <span>index.html (Dokumen Three.js / Canvas Aktif)</span>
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

          {/* TAB 3: Penjelajah Sandbox Bawaan */}
          {activeRightTab === 'sandboxes' && (
            <div className="w-full h-full p-4 sm:p-6 overflow-y-auto">
              <div className="max-w-4xl mx-auto space-y-6">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-sky-400" />
                    Katalog Sandbox Bawaan NgeeBuild
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Pilih salah satu sandbox untuk dimuat langsung ke runner tanpa menunggu kompilasi AI.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {sandboxes.slice(0, 12).map((sb) => (
                    <div
                      key={sb.id}
                      className="p-3.5 sm:p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 transition-all flex flex-col justify-between group"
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
                        <h3 className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-sky-400 transition-colors">
                          {sb.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Folder: <code className="text-slate-500 text-[10px]">{sb.subId}</code>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLoadSandbox(sb)}
                        className="mt-3.5 flex items-center justify-center gap-1.5 w-full py-2 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-lg transition-all cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Jalankan di Pratinjau</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Konsol Log Sistem */}
          {activeRightTab === 'console' && (
            <div className="w-full h-full p-4 bg-slate-950 font-mono text-xs overflow-y-auto space-y-2">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-slate-400">
                <span>Catatan Log Sistem & Runtime</span>
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="text-[11px] text-slate-500 hover:text-slate-300"
                >
                  Bersihkan Log
                </button>
              </div>
              {consoleLogs.map((log, i) => (
                <div key={i} className="text-slate-400 flex items-start gap-2">
                  <span className="text-slate-600 select-none">&gt;</span>
                  <span className={log.includes('[Kesalahan]') || log.includes('[Error]') ? 'text-rose-400' : log.includes('[Kompilator]') || log.includes('[Build') ? 'text-emerald-400' : 'text-slate-300'}>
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
