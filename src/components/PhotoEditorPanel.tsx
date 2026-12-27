import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Upload,
  Download,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Undo2,
  Redo2,
  Sliders,
  Sparkles,
  Crop,
  Type,
  Brush,
  Trash2,
  Copy,
  Check,
  Columns2,
  Wand2,
  Image as ImageIcon,
  MessageSquarePlus,
  AlertCircle,
} from 'lucide-react';
import type { CropRatio, PhotoEditState, PhotoPresetId, PhotoStroke, PhotoTextOverlay } from '../types';
import {
  PHOTO_PRESETS,
  applyPreset,
  createSamplePhotoDataUrl,
} from '../utils/photoCommandParser';

interface PhotoEditorPanelProps {
  imageSrc: string | null;
  onImageSrcChange: (src: string, fileName?: string) => void;
  editState: PhotoEditState;
  onChangeState: (next: PhotoEditState, pushHistory?: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onSendSnapshotToChat?: (dataUrl: string, note: string) => void;
  bankaiConfigured: boolean;
  bankaiDefaultModel: string;
  isBankaiBusy: boolean;
  bankaiError: string | null;
  onRunBankaiEdit: (prompt: string, sourceDataUrl: string, model: string, size: string) => Promise<void>;
}

const CROP_RATIOS: Array<{ id: CropRatio; label: string; ratio?: number }> = [
  { id: 'original', label: 'Asli' },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
];

const COLOR_SWATCHES = ['#ffffff', '#0f172a', '#38bdf8', '#f43f5e', '#facc15', '#34d399', '#a855f7'];

function computeFilterString(state: PhotoEditState): string {
  const parts: string[] = [
    `brightness(${state.brightness}%)`,
    `contrast(${state.contrast}%)`,
    `saturate(${state.saturation}%)`,
  ];
  if (state.hueRotate !== 0) parts.push(`hue-rotate(${state.hueRotate}deg)`);
  if (state.sepia > 0) parts.push(`sepia(${state.sepia}%)`);
  if (state.grayscale > 0) parts.push(`grayscale(${state.grayscale}%)`);
  if (state.blur > 0) parts.push(`blur(${state.blur}px)`);
  if (state.invert > 0) parts.push(`invert(${state.invert}%)`);
  return parts.join(' ');
}

function getSourceCropRect(
  imgW: number,
  imgH: number,
  cropRatio: CropRatio
): { sx: number; sy: number; sw: number; sh: number } {
  const entry = CROP_RATIOS.find((r) => r.id === cropRatio);
  if (!entry || !entry.ratio) {
    return { sx: 0, sy: 0, sw: imgW, sh: imgH };
  }
  const targetRatio = entry.ratio;
  const imgRatio = imgW / imgH;
  if (imgRatio > targetRatio) {
    const sw = imgH * targetRatio;
    return { sx: (imgW - sw) / 2, sy: 0, sw, sh: imgH };
  }
  const sh = imgW / targetRatio;
  return { sx: 0, sy: (imgH - sh) / 2, sw: imgW, sh };
}

export default function PhotoEditorPanel({
  imageSrc,
  onImageSrcChange,
  editState,
  onChangeState,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onReset,
  onSendSnapshotToChat,
  bankaiConfigured,
  bankaiDefaultModel,
  isBankaiBusy,
  bankaiError,
  onRunBankaiEdit,
}: PhotoEditorPanelProps) {
  const [toolTab, setToolTab] = useState<'bankai' | 'filter' | 'adjust' | 'transform' | 'annotate'>('bankai');
  const [bankaiPrompt, setBankaiPrompt] = useState('');
  const [bankaiModel, setBankaiModel] = useState(bankaiDefaultModel || 'gpt-image-1');
  const [bankaiSize, setBankaiSize] = useState('auto');
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [compareSplit, setCompareSplit] = useState(false);
  const [splitPos, setSplitPos] = useState(50);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Text overlay form state
  const [newText, setNewText] = useState('');
  const [newTextColor, setNewTextColor] = useState('#ffffff');
  const [newTextSize, setNewTextSize] = useState(64);
  const [newTextY, setNewTextY] = useState(85);

  // Brush drawing state
  const [brushEnabled, setBrushEnabled] = useState(false);
  const [brushColor, setBrushColor] = useState('#38bdf8');
  const [brushSize, setBrushSize] = useState(10);
  const activeStrokeRef = useRef<PhotoStroke | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (bankaiDefaultModel) setBankaiModel(bankaiDefaultModel);
  }, [bankaiDefaultModel]);

  const renderCanvas = useCallback(
    (includeEdits = true, draftStroke?: PhotoStroke | null): HTMLCanvasElement | null => {
      const canvas = canvasRef.current;
      const img = loadedImageRef.current;
      if (!canvas || !img) return null;

      const isQuarterTurn = editState.rotation === 90 || editState.rotation === 270;
      const effW = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
      const effH = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

      const { sx, sy, sw, sh } = getSourceCropRect(effW, effH, includeEdits ? editState.cropRatio : 'original');

      // Render into full-resolution target (capped safely at 2048px for snappy performance)
      const maxDim = 2048;
      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const outW = Math.max(1, Math.round(sw * scale));
      const outH = Math.max(1, Math.round(sh * scale));

      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.clearRect(0, 0, outW, outH);

      // Step 1: draw rotated/flipped image onto an offscreen canvas for clean crop mapping
      const temp = document.createElement('canvas');
      temp.width = Math.max(1, Math.round(effW * scale));
      temp.height = Math.max(1, Math.round(effH * scale));
      const tctx = temp.getContext('2d');
      if (tctx) {
        tctx.save();
        if (includeEdits) {
          tctx.filter = computeFilterString(editState);
        }
        tctx.translate(temp.width / 2, temp.height / 2);
        if (includeEdits) {
          tctx.rotate((editState.rotation * Math.PI) / 180);
          tctx.scale(editState.flipH ? -1 : 1, editState.flipV ? -1 : 1);
        }
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        tctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        tctx.restore();
      }

      // Step 2: blit cropped region
      ctx.drawImage(
        temp,
        sx * scale,
        sy * scale,
        sw * scale,
        sh * scale,
        0,
        0,
        outW,
        outH
      );

      if (includeEdits) {
        // Temperature overlay (warm amber / cool cyan tint)
        if (editState.temperature !== 0) {
          const alpha = Math.abs(editState.temperature) / 380;
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          ctx.fillStyle =
            editState.temperature > 0
              ? `rgba(255, 162, 60, ${Math.min(0.65, alpha * 2.2)})`
              : `rgba(56, 189, 248, ${Math.min(0.65, alpha * 2.2)})`;
          ctx.fillRect(0, 0, outW, outH);
          ctx.restore();
        }

        // Vignette
        if (editState.vignette > 0) {
          const cx = outW / 2;
          const cy = outH / 2;
          const innerR = Math.min(outW, outH) * 0.25;
          const outerR = Math.hypot(cx, cy);
          const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, editState.vignette / 110)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, outW, outH);
        }

        // Brush strokes
        const allStrokes = draftStroke ? [...editState.strokes, draftStroke] : editState.strokes;
        for (const stroke of allStrokes) {
          if (stroke.points.length < 2) continue;
          ctx.save();
          ctx.strokeStyle = stroke.color;
          ctx.lineWidth = Math.max(2, (stroke.size / 1000) * outW);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(stroke.points[0].x * outW, stroke.points[0].y * outH);
          for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(stroke.points[i].x * outW, stroke.points[i].y * outH);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Text overlays
        for (const txt of editState.texts) {
          const fontPx = Math.max(14, Math.round((txt.size / 1000) * outW));
          ctx.save();
          ctx.font = `${txt.bold ? '800' : '500'} ${fontPx}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = txt.color;
          if (txt.shadow) {
            ctx.shadowColor = 'rgba(0,0,0,0.75)';
            ctx.shadowBlur = Math.max(4, fontPx * 0.18);
            ctx.shadowOffsetY = Math.max(2, fontPx * 0.06);
          }
          ctx.fillText(txt.text, (txt.x / 100) * outW, (txt.y / 100) * outH);
          ctx.restore();
        }
      }

      setCanvasDims({ w: outW, h: outH });
      return canvas;
    },
    [editState]
  );

  // Load image whenever imageSrc changes
  useEffect(() => {
    if (!imageSrc) {
      loadedImageRef.current = null;
      setCanvasDims({ w: 0, h: 0 });
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImageRef.current = img;
      renderCanvas(true);
    };
    img.src = imageSrc;
  }, [imageSrc, renderCanvas]);

  // Re-render when editState updates
  useEffect(() => {
    if (loadedImageRef.current) {
      renderCanvas(true);
    }
  }, [editState, renderCanvas]);

  // Paste image from clipboard anywhere on panel
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            readFileAsDataUrl(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const readFileAsDataUrl = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImageSrcChange(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const getExportDataUrl = (mime = exportFormat): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImageRef.current) return null;
    try {
      return canvas.toDataURL(mime, 0.92);
    } catch {
      return null;
    }
  };

  const handleDownload = () => {
    const dataUrl = getExportDataUrl(exportFormat);
    if (!dataUrl) return;
    const ext = exportFormat === 'image/jpeg' ? 'jpg' : exportFormat === 'image/webp' ? 'webp' : 'png';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ngeebuild-foto-${Date.now()}.${ext}`;
    a.click();
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 2000);
    } catch {
      // Clipboard API may be blocked in some browsers
    }
  };

  const handleSubmitBankai = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!bankaiPrompt.trim() || !imageSrc || isBankaiBusy) return;
    const sourceUrl = getExportDataUrl('image/png') || imageSrc;
    await onRunBankaiEdit(bankaiPrompt.trim(), sourceUrl, bankaiModel, bankaiSize);
    setBankaiPrompt('');
  };

  // Pointer drawing handlers for Brush tool
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!brushEnabled || toolTab !== 'annotate' || !loadedImageRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    activeStrokeRef.current = {
      id: `st_${Date.now()}`,
      color: brushColor,
      size: brushSize,
      points: [pt],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    activeStrokeRef.current.points.push(pt);
    renderCanvas(true, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished.points.length >= 2) {
      onChangeState({ ...editState, strokes: [...editState.strokes, finished] }, true);
    }
  };

  const handleAddText = () => {
    if (!newText.trim()) return;
    const overlay: PhotoTextOverlay = {
      id: `txt_${Date.now()}`,
      text: newText.trim(),
      x: 50,
      y: newTextY,
      size: newTextSize,
      color: newTextColor,
      bold: true,
      shadow: true,
    };
    onChangeState({ ...editState, texts: [...editState.texts, overlay] }, true);
    setNewText('');
  };

  const bankaiSuggestions = [
    'Ubah latar belakang menjadi kota cyberpunk malam hari dengan lampu neon biru dan ungu',
    'Tingkatkan pencahayaan menjadi golden hour sinematik dan tajam',
    'Hapus objek yang mengganggu di latar belakang dan buat bokeh lembut',
    'Ubah gaya foto menjadi ilustrasi anime modern berkualitas tinggi',
  ];

  return (
    <div
      className="w-full h-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) readFileAsDataUrl(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) readFileAsDataUrl(file);
          e.target.value = '';
        }}
      />

      {/* Top Action Bar */}
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Unggah Foto</span>
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Urungkan (Undo)"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ulangi (Redo)"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={!imageSrc}
            title="Reset semua edit"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {imageSrc && (
            <button
              type="button"
              onClick={() => setCompareSplit((v) => !v)}
              title="Bandingkan Sebelum / Sesudah"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                compareSplit
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bandingkan</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`text-[10px] font-mono px-2 py-1 rounded-md border ${
              bankaiConfigured
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
            }`}
          >
            {bankaiConfigured ? 'Bankai Aktif' : 'Bankai Belum Dikonfigurasi'}
          </span>

          {imageSrc && onSendSnapshotToChat && (
            <button
              type="button"
              onClick={() => {
                const url = getExportDataUrl('image/png');
                if (url) onSendSnapshotToChat(url, 'Pratinjau hasil edit foto saat ini');
              }}
              title="Kirim pratinjau ke obrolan"
              className="hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Kirim</span>
            </button>
          )}

          {imageSrc && (
            <>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'image/png' | 'image/jpeg' | 'image/webp')}
                className="bg-slate-800 border border-slate-700 text-slate-200 text-[11px] rounded-lg px-1.5 py-1.5 outline-none"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WEBP</option>
              </select>
              <button
                type="button"
                onClick={handleCopyImage}
                title="Salin gambar ke clipboard"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                {copiedImg ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Unduh</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Canvas Stage */}
      <div
        className={`flex-1 min-h-0 relative flex items-center justify-center p-3 sm:p-5 overflow-hidden bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] ${
          isDraggingFile ? 'ring-2 ring-inset ring-sky-400 bg-sky-500/10' : ''
        }`}
      >
        {!imageSrc ? (
          <div className="max-w-md w-full p-6 rounded-2xl border border-dashed border-slate-700 bg-slate-900/75 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-sky-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-100">Editor Foto NgeeBuild + Bankai</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Unggah foto (klik, seret & lepas, atau tempel <kbd className="bg-slate-800 px-1 rounded">Ctrl+V</kbd>). Anda dapat mengedit dengan prompt AI Bankai atau menggunakan alat filter, potong, teks, dan kuas secara langsung.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Pilih Foto dari Perangkat</span>
              </button>
            </div>
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
                Atau coba foto sampel:
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'sunset', label: 'Senja' },
                    { id: 'neon', label: 'Kota Neon' },
                    { id: 'portrait', label: 'Studio' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onImageSrcChange(createSamplePhotoDataUrl(s.id), `sampel-${s.id}.png`)}
                    className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer border border-slate-700/70"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative max-w-full max-h-full flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`max-w-full max-h-full object-contain rounded-xl shadow-2xl border border-slate-800 bg-slate-900 ${
                brushEnabled && toolTab === 'annotate' ? 'cursor-crosshair touch-none' : ''
              }`}
              style={{ maxHeight: 'calc(100vh - 320px)' }}
            />

            {/* Before/After overlay */}
            {compareSplit && (
              <div
                className="absolute inset-0 overflow-hidden rounded-xl pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <img
                  src={imageSrc}
                  alt="Foto Asli"
                  className="w-full h-full object-contain"
                />
                <span className="absolute top-2 left-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/70 text-white">
                  ASLI
                </span>
              </div>
            )}
            {compareSplit && (
              <>
                <span className="absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/85 text-slate-950 pointer-events-none">
                  HASIL
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label="Geser perbandingan sebelum dan sesudah"
                  className="absolute inset-x-0 bottom-3 mx-auto w-48 accent-sky-400 cursor-ew-resize"
                />
              </>
            )}

            {isBankaiBusy && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center gap-2 text-sky-300">
                <Sparkles className="w-8 h-8 animate-spin" />
                <span className="text-xs font-semibold">Bankai sedang mengedit foto...</span>
                <span className="text-[11px] text-slate-400">Mohon tunggu hingga hasil dikirim</span>
              </div>
            )}

            {canvasDims.w > 0 && (
              <span className="absolute bottom-2 left-2 text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 text-slate-400 border border-slate-800 pointer-events-none">
                {canvasDims.w}×{canvasDims.h}px
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Editing Controls Dock */}
      <div className="border-t border-slate-800 bg-slate-900/90 shrink-0">
        {/* Tool Tabs */}
        <div className="flex items-center gap-1 px-2 py-1.5 border-b border-slate-800/80 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'bankai', label: 'Edit AI Bankai', icon: Wand2 },
              { id: 'filter', label: 'Filter', icon: Sparkles },
              { id: 'adjust', label: 'Sesuaikan', icon: Sliders },
              { id: 'transform', label: 'Potong & Putar', icon: Crop },
              { id: 'annotate', label: 'Teks & Kuas', icon: Type },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setToolTab(t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  toolTab === t.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tool Panel Body */}
        <div className="p-3 max-h-[185px] overflow-y-auto">
          {toolTab === 'bankai' && (
            <div className="space-y-2.5">
              {!bankaiConfigured && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Gateway Bankai belum aktif di server. Tambahkan <strong>BANKAI_API_KEY</strong> dan <strong>BANKAI_BASE_URL</strong> di panel <strong>Settings &gt; Secrets</strong> untuk menjalankan edit foto AI langsung lewat Bankai. Sementara itu semua filter, potong, teks, dan kuas tetap berfungsi langsung.
                  </span>
                </div>
              )}

              {bankaiError && (
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
                  {bankaiError}
                </div>
              )}

              <form onSubmit={handleSubmitBankai} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={bankaiPrompt}
                  onChange={(e) => setBankaiPrompt(e.target.value)}
                  placeholder={
                    imageSrc
                      ? 'Perintah edit foto untuk Bankai (contoh: ubah langit jadi senja dramatis)...'
                      : 'Unggah foto terlebih dahulu untuk diedit oleh Bankai...'
                  }
                  disabled={!imageSrc || isBankaiBusy}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500 disabled:opacity-50"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={bankaiModel}
                    onChange={(e) => setBankaiModel(e.target.value)}
                    title="Nama model image edit di Bankai"
                    className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-[11px] font-mono text-slate-300 outline-none focus:border-sky-500"
                  />
                  <select
                    value={bankaiSize}
                    onChange={(e) => setBankaiSize(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-[11px] text-slate-300 outline-none"
                  >
                    <option value="auto">Otomatis</option>
                    <option value="1024x1024">1024²</option>
                    <option value="1536x1024">1536×1024</option>
                    <option value="1024x1536">1024×1536</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!imageSrc || !bankaiPrompt.trim() || isBankaiBusy}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 disabled:opacity-40 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Proses Bankai</span>
                  </button>
                </div>
              </form>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {bankaiSuggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={!imageSrc}
                    onClick={() => setBankaiPrompt(s)}
                    className="text-[10px] shrink-0 px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 border border-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {toolTab === 'filter' && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {PHOTO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!imageSrc}
                  onClick={() => onChangeState(applyPreset(editState, preset.id as PhotoPresetId), true)}
                  className={`shrink-0 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-40 ${
                    editState.preset === preset.id
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          {toolTab === 'adjust' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2.5 text-[11px]">
              {(
                [
                  { key: 'brightness', label: 'Kecerahan', min: 20, max: 200, unit: '%' },
                  { key: 'contrast', label: 'Kontras', min: 20, max: 200, unit: '%' },
                  { key: 'saturation', label: 'Saturasi', min: 0, max: 200, unit: '%' },
                  { key: 'temperature', label: 'Suhu Warna', min: -100, max: 100, unit: '' },
                  { key: 'hueRotate', label: 'Rona (Hue)', min: -180, max: 180, unit: '°' },
                  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                  { key: 'grayscale', label: 'Hitam Putih', min: 0, max: 100, unit: '%' },
                  { key: 'blur', label: 'Buram (Blur)', min: 0, max: 20, unit: 'px' },
                  { key: 'vignette', label: 'Vignette', min: 0, max: 100, unit: '%' },
                  { key: 'invert', label: 'Negatif', min: 0, max: 100, unit: '%' },
                ] as const
              ).map((ctrl) => (
                <label key={ctrl.key} className="space-y-1 block">
                  <div className="flex justify-between text-slate-300">
                    <span>{ctrl.label}</span>
                    <span className="font-mono text-sky-400">
                      {editState[ctrl.key]}
                      {ctrl.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={editState[ctrl.key]}
                    disabled={!imageSrc}
                    onChange={(e) =>
                      onChangeState({ ...editState, [ctrl.key]: Number(e.target.value) }, false)
                    }
                    onMouseUp={() => onChangeState({ ...editState }, true)}
                    onTouchEnd={() => onChangeState({ ...editState }, true)}
                    className="w-full accent-sky-500 h-1.5 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          )}

          {toolTab === 'transform' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!imageSrc}
                  onClick={() => onChangeState({ ...editState, rotation: (editState.rotation + 270) % 360 }, true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 hover:border-sky-500 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  disabled={!imageSrc}
                  onClick={() => onChangeState({ ...editState, rotation: (editState.rotation + 90) % 360 }, true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 hover:border-sky-500 cursor-pointer disabled:opacity-40"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>+90°</span>
                </button>
                <button
                  type="button"
                  disabled={!imageSrc}
                  onClick={() => onChangeState({ ...editState, flipH: !editState.flipH }, true)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer disabled:opacity-40 ${
                    editState.flipH
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-700 text-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Balik H</span>
                </button>
                <button
                  type="button"
                  disabled={!imageSrc}
                  onClick={() => onChangeState({ ...editState, flipV: !editState.flipV }, true)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer disabled:opacity-40 ${
                    editState.flipV
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-700 text-slate-200'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>Balik V</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 mr-1">Rasio Potong:</span>
                {CROP_RATIOS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!imageSrc}
                    onClick={() => onChangeState({ ...editState, cropRatio: r.id }, true)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border cursor-pointer disabled:opacity-40 ${
                      editState.cropRatio === r.id
                        ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                        : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {toolTab === 'annotate' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {/* Text overlay controls */}
              <div className="space-y-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-sky-400" />
                    Tambah Teks
                  </span>
                  {editState.texts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeState({ ...editState, texts: [] }, true)}
                      className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus ({editState.texts.length})
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newText}
                    onChange={(e) => setNewText(e.target.value)}
                    placeholder="Ketik teks/watermark..."
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    disabled={!imageSrc || !newText.trim()}
                    onClick={handleAddText}
                    className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <div className="flex items-center gap-1">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewTextColor(c)}
                        className={`w-4 h-4 rounded-full border cursor-pointer ${
                          newTextColor === c ? 'border-sky-400 scale-110' : 'border-slate-600'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-1">
                    Posisi Y
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={newTextY}
                      onChange={(e) => setNewTextY(Number(e.target.value))}
                      className="w-16 accent-sky-500"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    Ukuran
                    <input
                      type="range"
                      min={28}
                      max={120}
                      value={newTextSize}
                      onChange={(e) => setNewTextSize(Number(e.target.value))}
                      className="w-16 accent-sky-500"
                    />
                  </label>
                </div>
              </div>

              {/* Brush controls */}
              <div className="space-y-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Brush className="w-3.5 h-3.5 text-cyan-400" />
                    Kuas Coretan
                  </span>
                  <div className="flex items-center gap-1.5">
                    {editState.strokes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangeState({ ...editState, strokes: [] }, true)}
                        className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Hapus ({editState.strokes.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setBrushEnabled((v) => !v)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                        brushEnabled
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {brushEnabled ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  {brushEnabled
                    ? 'Geser jari atau mouse langsung di atas foto untuk menggambar.'
                    : 'Aktifkan kuas untuk menggambar coretan bebas di atas foto.'}
                </p>
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <div className="flex items-center gap-1">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBrushColor(c)}
                        className={`w-4 h-4 rounded-full border cursor-pointer ${
                          brushColor === c ? 'border-sky-400 scale-110' : 'border-slate-600'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-1">
                    Tebal: {brushSize}
                    <input
                      type="range"
                      min={2}
                      max={40}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-20 accent-sky-500"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
