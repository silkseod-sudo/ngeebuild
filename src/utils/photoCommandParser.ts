import type { CropRatio, PhotoEditState, PhotoPresetId, PhotoTextOverlay } from '../types';

export const DEFAULT_PHOTO_STATE: PhotoEditState = {
  preset: 'normal',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  hueRotate: 0,
  sepia: 0,
  grayscale: 0,
  blur: 0,
  invert: 0,
  vignette: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  cropRatio: 'original',
  texts: [],
  strokes: [],
};

export interface PhotoPresetDef {
  id: PhotoPresetId;
  label: string;
  values: Partial<PhotoEditState>;
}

export const PHOTO_PRESETS: PhotoPresetDef[] = [
  {
    id: 'normal',
    label: 'Normal',
    values: {
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      hueRotate: 0,
      sepia: 0,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 0,
    },
  },
  {
    id: 'cinematic',
    label: 'Sinematik',
    values: {
      brightness: 96,
      contrast: 122,
      saturation: 90,
      temperature: 12,
      hueRotate: -4,
      sepia: 8,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 42,
    },
  },
  {
    id: 'vintage',
    label: 'Vintage',
    values: {
      brightness: 104,
      contrast: 92,
      saturation: 72,
      temperature: 22,
      hueRotate: 0,
      sepia: 48,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 35,
    },
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    values: {
      brightness: 105,
      contrast: 132,
      saturation: 155,
      temperature: -18,
      hueRotate: -24,
      sepia: 0,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 38,
    },
  },
  {
    id: 'bw',
    label: 'Hitam Putih',
    values: {
      brightness: 102,
      contrast: 128,
      saturation: 0,
      temperature: 0,
      hueRotate: 0,
      sepia: 0,
      grayscale: 100,
      blur: 0,
      invert: 0,
      vignette: 28,
    },
  },
  {
    id: 'tropical',
    label: 'Tropis Hangat',
    values: {
      brightness: 108,
      contrast: 108,
      saturation: 128,
      temperature: 28,
      hueRotate: 4,
      sepia: 10,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 12,
    },
  },
  {
    id: 'cool-neon',
    label: 'Neon Dingin',
    values: {
      brightness: 100,
      contrast: 118,
      saturation: 135,
      temperature: -32,
      hueRotate: 12,
      sepia: 0,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 24,
    },
  },
  {
    id: 'faded',
    label: 'Film Pudar',
    values: {
      brightness: 112,
      contrast: 82,
      saturation: 78,
      temperature: 10,
      hueRotate: 0,
      sepia: 18,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 20,
    },
  },
  {
    id: 'hdr',
    label: 'HDR Tajam',
    values: {
      brightness: 103,
      contrast: 140,
      saturation: 132,
      temperature: 0,
      hueRotate: 0,
      sepia: 0,
      grayscale: 0,
      blur: 0,
      invert: 0,
      vignette: 18,
    },
  },
];

export function applyPreset(current: PhotoEditState, presetId: PhotoPresetId): PhotoEditState {
  const found = PHOTO_PRESETS.find((p) => p.id === presetId);
  if (!found) return current;
  return {
    ...current,
    ...found.values,
    preset: presetId,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(val)));
}

function extractPercent(text: string, fallback: number): number {
  const match = text.match(/(\d{1,3})\s*%?/);
  if (!match) return fallback;
  const num = parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(num, 100);
}

export interface ParsedPhotoCommand {
  nextState: PhotoEditState;
  changes: string[];
  matched: boolean;
}

export function isLikelyPhotoEditCommand(text: string): boolean {
  return /terang|gelap|cerah|brightness|kontras|contrast|saturasi|warna|hangat|warm|dingin|cool|hitam putih|bw|grayscale|monokrom|sepia|vintage|retro|jadul|sinematik|cinematic|cyberpunk|neon|pudar|faded|hdr|blur|buram|bokeh|vignette|invert|negatif|putar|rotate|balik|flip|cermin|potong|crop|rasio|1:1|16:9|9:16|4:3|3:4|teks|tulis|judul|watermark|reset|normal|asli|hapus coretan|hapus teks|foto|gambar|edit/i.test(
    text
  );
}

/**
 * Parse natural Indonesian/English chat instructions into real PhotoEditState mutations.
 */
export function parsePhotoCommand(prompt: string, current: PhotoEditState): ParsedPhotoCommand {
  const raw = prompt.trim();
  const lower = raw.toLowerCase();
  let next: PhotoEditState = {
    ...current,
    texts: [...current.texts],
    strokes: [...current.strokes],
  };
  const changes: string[] = [];

  // Reset
  if (/\b(reset|kembalikan|kembali ke asli|awal|normal saja|hapus semua edit)\b/i.test(lower)) {
    next = { ...DEFAULT_PHOTO_STATE, texts: [], strokes: [] };
    changes.push('Mengembalikan foto ke pengaturan asli');
    return { nextState: next, changes, matched: true };
  }

  // Presets
  if (/hitam putih|black and white|\bbw\b|grayscale|monokrom|abu-abu/i.test(lower)) {
    next = applyPreset(next, 'bw');
    changes.push('Menerapkan filter Hitam Putih');
    if (/dramatis|tajam|kuat/i.test(lower)) {
      next.contrast = clamp(next.contrast + 22, 0, 200);
      next.vignette = clamp(next.vignette + 25, 0, 100);
      changes.push('Menambah kontras dramatis & vignette');
    }
  } else if (/cyberpunk/i.test(lower)) {
    next = applyPreset(next, 'cyberpunk');
    changes.push('Menerapkan filter Cyberpunk Neon');
  } else if (/sinematik|cinematic|film bioskop/i.test(lower)) {
    next = applyPreset(next, 'cinematic');
    changes.push('Menerapkan filter Sinematik');
  } else if (/vintage|retro|jadul|klasik|lama/i.test(lower)) {
    next = applyPreset(next, 'vintage');
    changes.push('Menerapkan filter Vintage');
  } else if (/tropis|sunset|senja/i.test(lower)) {
    next = applyPreset(next, 'tropical');
    changes.push('Menerapkan filter Tropis Hangat');
  } else if (/neon dingin|cool neon|dingin futuristik/i.test(lower)) {
    next = applyPreset(next, 'cool-neon');
    changes.push('Menerapkan filter Neon Dingin');
  } else if (/pudar|faded|matte|pastel/i.test(lower)) {
    next = applyPreset(next, 'faded');
    changes.push('Menerapkan filter Film Pudar');
  } else if (/\bhdr\b|tajam sekali|detail tajam/i.test(lower)) {
    next = applyPreset(next, 'hdr');
    changes.push('Menerapkan filter HDR Tajam');
  }

  // Brightness
  if (/lebih terang|terangkan|cerahkan|cerah|brighter|terang/i.test(lower) && !/kurangi terang|jangan terang/i.test(lower)) {
    const delta = extractPercent(lower, 20);
    next.brightness = clamp(next.brightness + delta, 20, 200);
    changes.push(`Meningkatkan kecerahan menjadi ${next.brightness}%`);
  } else if (/lebih gelap|gelapkan|redup|darker|gelap|kurangi terang|kurangi cerah/i.test(lower)) {
    const delta = extractPercent(lower, 20);
    next.brightness = clamp(next.brightness - delta, 20, 200);
    changes.push(`Mengurangi kecerahan menjadi ${next.brightness}%`);
  }

  // Contrast
  if (/tambah kontras|lebih kontras|tingkatkan kontras|dramatis|tajam|high contrast/i.test(lower)) {
    const delta = extractPercent(lower, 20);
    next.contrast = clamp(next.contrast + delta, 20, 200);
    changes.push(`Meningkatkan kontras menjadi ${next.contrast}%`);
  } else if (/kurangi kontras|lembut|soft|low contrast|turunkan kontras/i.test(lower)) {
    const delta = extractPercent(lower, 18);
    next.contrast = clamp(next.contrast - delta, 20, 200);
    changes.push(`Mengurangi kontras menjadi ${next.contrast}%`);
  }

  // Saturation
  if (/lebih hidup|warna cerah|vibrant|saturasi naik|tambah saturasi|kaya warna|vivid/i.test(lower)) {
    const delta = extractPercent(lower, 25);
    next.saturation = clamp(next.saturation + delta, 0, 200);
    changes.push(`Meningkatkan saturasi warna menjadi ${next.saturation}%`);
  } else if (/pucat|kurangi warna|kurangi saturasi|desaturasi|redupkan warna/i.test(lower)) {
    const delta = extractPercent(lower, 25);
    next.saturation = clamp(next.saturation - delta, 0, 200);
    changes.push(`Mengurangi saturasi warna menjadi ${next.saturation}%`);
  }

  // Temperature
  if (/hangat|warm|oranye|kuning|emas|golden/i.test(lower)) {
    next.temperature = clamp(next.temperature + 28, -100, 100);
    changes.push(`Menghangatkan suhu warna (${next.temperature > 0 ? '+' : ''}${next.temperature})`);
  } else if (/dingin|cool|biru|sejuk|es/i.test(lower)) {
    next.temperature = clamp(next.temperature - 28, -100, 100);
    changes.push(`Mendinginkan suhu warna (${next.temperature})`);
  }

  // Sepia
  if (/sepia|cokelat/i.test(lower)) {
    next.sepia = clamp(next.sepia + 55, 0, 100);
    changes.push(`Menambahkan efek sepia (${next.sepia}%)`);
  }

  // Blur / bokeh
  if (/blur|buram|kabur|bokeh/i.test(lower)) {
    next.blur = /kuat|banyak|berat/i.test(lower) ? 6 : 3;
    changes.push(`Menambahkan efek buram (${next.blur}px)`);
  } else if (/hilangkan blur|hapus blur|fokus/i.test(lower)) {
    next.blur = 0;
    changes.push('Menghapus efek buram');
  }

  // Vignette
  if (/vignette|pinggir gelap|tepi gelap|fokus tengah/i.test(lower)) {
    next.vignette = clamp(Math.max(next.vignette, 50) + (/kuat|dramatis/i.test(lower) ? 20 : 0), 0, 100);
    changes.push(`Menambahkan vignette (${next.vignette}%)`);
  } else if (/hapus vignette|tanpa vignette/i.test(lower)) {
    next.vignette = 0;
    changes.push('Menghapus vignette');
  }

  // Invert
  if (/invert|negatif|balik warna/i.test(lower)) {
    next.invert = next.invert > 0 ? 0 : 100;
    changes.push(next.invert > 0 ? 'Mengaktifkan efek negatif (invert)' : 'Menonaktifkan efek negatif');
  }

  // Rotation
  if (/putar 180|balik 180|jungkir/i.test(lower)) {
    next.rotation = (next.rotation + 180) % 360;
    changes.push(`Memutar foto ke ${next.rotation}°`);
  } else if (/putar kiri|rotate left|berlawanan/i.test(lower)) {
    next.rotation = (next.rotation + 270) % 360;
    changes.push(`Memutar foto ke kiri (${next.rotation}°)`);
  } else if (/putar|rotate|miring/i.test(lower)) {
    next.rotation = (next.rotation + 90) % 360;
    changes.push(`Memutar foto ke kanan (${next.rotation}°)`);
  }

  // Flip
  if (/balik vertikal|flip v|atas bawah/i.test(lower)) {
    next.flipV = !next.flipV;
    changes.push('Membalik foto secara vertikal');
  } else if (/balik|flip|cermin|mirror/i.test(lower)) {
    next.flipH = !next.flipH;
    changes.push('Membalik foto secara horizontal (efek cermin)');
  }

  // Crop ratio
  const ratioMap: Array<{ regex: RegExp; ratio: CropRatio; label: string }> = [
    { regex: /1\s*:\s*1|persegi|kotak|square|instagram feed/i, ratio: '1:1', label: '1:1 (Persegi)' },
    { regex: /16\s*:\s*9|youtube|landscape|widescreen/i, ratio: '16:9', label: '16:9 (Lanskap)' },
    { regex: /9\s*:\s*16|story|reels|tiktok|portrait|vertikal/i, ratio: '9:16', label: '9:16 (Vertikal)' },
    { regex: /4\s*:\s*3/i, ratio: '4:3', label: '4:3' },
    { regex: /3\s*:\s*4/i, ratio: '3:4', label: '3:4' },
    { regex: /rasio asli|tidak potong|batal potong/i, ratio: 'original', label: 'Rasio Asli' },
  ];
  for (const item of ratioMap) {
    if (item.regex.test(lower)) {
      next.cropRatio = item.ratio;
      changes.push(`Memotong rasio foto ke ${item.label}`);
      break;
    }
  }

  // Clear text or strokes
  if (/hapus teks|bersihkan teks/i.test(lower)) {
    next.texts = [];
    changes.push('Menghapus semua overlay teks');
  }
  if (/hapus coretan|bersihkan coretan|hapus gambar kuas/i.test(lower)) {
    next.strokes = [];
    changes.push('Menghapus semua coretan kuas');
  }

  // Add text overlay
  const textCmdMatch = raw.match(
    /(?:tambah(?:kan)?|tulis|beri|kasih|buat)\s+(?:teks|tulisan|judul|caption|watermark)\s+["'“”]?([^"'“”\n,]+)["'“”]?/i
  );
  if (textCmdMatch && textCmdMatch[1]?.trim()) {
    const labelText = textCmdMatch[1].trim();
    const isTop = /atas|top/i.test(lower);
    const isCenter = /tengah|center/i.test(lower);
    const color =
      /kuning|emas/i.test(lower)
        ? '#facc15'
        : /biru|cyan|neon/i.test(lower)
        ? '#38bdf8'
        : /merah/i.test(lower)
        ? '#f43f5e'
        : /hitam/i.test(lower)
        ? '#0f172a'
        : /hijau/i.test(lower)
        ? '#34d399'
        : '#ffffff';
    const overlay: PhotoTextOverlay = {
      id: `txt_${Date.now()}`,
      text: labelText,
      x: 50,
      y: isTop ? 15 : isCenter ? 50 : 85,
      size: 64,
      color,
      bold: true,
      shadow: true,
    };
    next.texts.push(overlay);
    changes.push(`Menambahkan teks "${labelText}"`);
  }

  return {
    nextState: next,
    changes,
    matched: changes.length > 0,
  };
}

/**
 * Generates attractive built-in sample images as data URLs so users can try
 * the photo editor immediately without uploading a file first.
 */
export function createSamplePhotoDataUrl(kind: 'sunset' | 'neon' | 'portrait'): string {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 720;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  if (kind === 'sunset') {
    const sky = ctx.createLinearGradient(0, 0, 0, 500);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.35, '#7c3aed');
    sky.addColorStop(0.7, '#f97316');
    sky.addColorStop(1, '#fde047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, c.width, c.height);

    // Sun
    const sunGrad = ctx.createRadialGradient(540, 390, 20, 540, 390, 140);
    sunGrad.addColorStop(0, '#fff7ed');
    sunGrad.addColorStop(0.5, '#fb923c');
    sunGrad.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(540, 390, 140, 0, Math.PI * 2);
    ctx.fill();

    // Mountains
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.moveTo(0, 500);
    ctx.lineTo(180, 320);
    ctx.lineTo(390, 440);
    ctx.lineTo(620, 260);
    ctx.lineTo(860, 430);
    ctx.lineTo(1080, 310);
    ctx.lineTo(1080, 520);
    ctx.lineTo(0, 520);
    ctx.closePath();
    ctx.fill();

    // Water reflection
    const water = ctx.createLinearGradient(0, 490, 0, 720);
    water.addColorStop(0, '#312e81');
    water.addColorStop(1, '#090d16');
    ctx.fillStyle = water;
    ctx.fillRect(0, 490, 1080, 230);

    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = `rgba(253, 224, 71, ${0.4 - i * 0.015})`;
      const w = 160 - i * 5;
      ctx.fillRect(540 - w / 2 + Math.sin(i) * 14, 505 + i * 8, w, 3);
    }
  } else if (kind === 'neon') {
    const bg = ctx.createLinearGradient(0, 0, 0, 720);
    bg.addColorStop(0, '#020617');
    bg.addColorStop(0.55, '#0f172a');
    bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 720);

    // Glow orbs
    const g1 = ctx.createRadialGradient(260, 240, 10, 260, 240, 260);
    g1.addColorStop(0, 'rgba(56,189,248,0.45)');
    g1.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, 1080, 720);

    const g2 = ctx.createRadialGradient(820, 220, 10, 820, 220, 260);
    g2.addColorStop(0, 'rgba(244,63,94,0.4)');
    g2.addColorStop(1, 'rgba(244,63,94,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, 1080, 720);

    // City skyline
    const buildings = [
      { x: 40, w: 90, h: 360 },
      { x: 145, w: 120, h: 460 },
      { x: 280, w: 80, h: 320 },
      { x: 380, w: 140, h: 520 },
      { x: 540, w: 100, h: 410 },
      { x: 660, w: 150, h: 490 },
      { x: 830, w: 105, h: 370 },
      { x: 950, w: 95, h: 440 },
    ];
    buildings.forEach((b, idx) => {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(b.x, 720 - b.h, b.w, b.h);
      ctx.strokeStyle = idx % 2 === 0 ? '#38bdf8' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, 720 - b.h, b.w, b.h);

      // Windows
      for (let wy = 720 - b.h + 24; wy < 680; wy += 28) {
        for (let wx = b.x + 14; wx < b.x + b.w - 18; wx += 22) {
          if ((wx + wy + idx) % 5 !== 0) {
            ctx.fillStyle = idx % 2 === 0 ? 'rgba(56,189,248,0.55)' : 'rgba(250,204,21,0.5)';
            ctx.fillRect(wx, wy, 10, 14);
          }
        }
      }
    });
  } else {
    // Abstract studio portrait card
    const bg = ctx.createLinearGradient(0, 0, 1080, 720);
    bg.addColorStop(0, '#0c4a6e');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#312e81');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 720);

    // Bokeh circles
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.16)' : 'rgba(168,85,247,0.16)';
      ctx.beginPath();
      ctx.arc((i * 173) % 1080, (i * 129) % 720, 45 + (i % 4) * 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center crystal composition
    ctx.save();
    ctx.translate(540, 360);
    const polyGrad = ctx.createLinearGradient(-150, -180, 150, 180);
    polyGrad.addColorStop(0, '#7dd3fc');
    polyGrad.addColorStop(0.5, '#38bdf8');
    polyGrad.addColorStop(1, '#6366f1');
    ctx.fillStyle = polyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -180);
    ctx.lineTo(150, 0);
    ctx.lineTo(0, 180);
    ctx.lineTo(-150, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -180);
    ctx.lineTo(0, 180);
    ctx.moveTo(-150, 0);
    ctx.lineTo(150, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  return c.toDataURL('image/png');
}
