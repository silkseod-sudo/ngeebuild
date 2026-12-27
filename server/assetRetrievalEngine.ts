import type { Admin3DAsset, AssetCategory, AssetFormat } from './admin3DAssetEngine.ts';

export type TargetGameRuntime =
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d'
  | 'multi-runtime';

export interface AssetRequirementItem {
  id: string;
  label: string;
  category: AssetCategory;
  quantity: number;
  keywords: string[];
  requiredAnimations: string[];
}

export interface AssetManifestEntry {
  requirementId: string;
  requirementLabel: string;
  requestedQuantity: number;
  assetId: string;
  name: string;
  category: AssetCategory;
  fileReference: string;
  format: AssetFormat;
  materialReferences: string[];
  animationReferences: string[];
  licenseMetadata: {
    license: string;
    source: string;
    attribution: string;
    commercialAllowed: boolean;
  };
  validationStatus: string;
  matchScore: number;
  matchReasons: string[];
}

export interface MissingAssetReport {
  requirementId: string;
  label: string;
  category: AssetCategory;
  requestedQuantity: number;
  matchedCount: number;
  reason: string;
  recommendedFallback: string;
}

export interface AssetManifest {
  runtime: TargetGameRuntime;
  prompt: string;
  requirements: AssetRequirementItem[];
  resolvedAssets: AssetManifestEntry[];
  missingAssets: MissingAssetReport[];
  rejectedAssetIds: string[];
  stats: {
    totalRequestedRequirements: number;
    satisfiedRequirements: number;
    partialRequirements: number;
    missingRequirements: number;
    totalCatalogScanned: number;
    validAssetsAvailable: number;
    rejectedFailedOrUnsafe: number;
  };
  generatedAt: number;
}

/** Extended internal asset metadata that may include validation report info from Phase 3 */
export interface RetrievableAssetRecord extends Omit<Admin3DAsset, 'validationStatus'> {
  validationStatus: 'pending' | 'processing' | 'valid' | 'warning' | 'failed' | 'validated';
  validationReport?: {
    materials?: Array<{ name: string }>;
    animationClips?: string[];
    hasSkeleton?: boolean;
    polygonCount?: number;
    meshCount?: number;
    boundingBox?: { size: [number, number, number] } | null;
  };
}

const RUNTIME_FORMAT_PRIORITY: Record<TargetGameRuntime, AssetFormat[]> = {
  'threejs-3d': ['glb', 'gltf', 'zip', 'obj', 'fbx'],
  'multi-runtime': ['glb', 'gltf', 'zip', 'obj', 'fbx'],
  'phaser-2d': ['gltf', 'glb'],
  'pixijs-2d': ['gltf', 'glb'],
  'canvas-2d': ['gltf', 'glb'],
};

const REQUIREMENT_PATTERNS: Array<{
  category: AssetCategory;
  regex: RegExp;
  label: string;
  keywords: string[];
}> = [
  {
    category: 'character',
    regex: /(\d+)?\s*(?:karakter\s*pria|character\s*male|pria|hero|player|protagonist|karakter\s*utama|karakter|character|orang|knight|kesatria|warrior|mage|archer|anime|avatar|girl|boy|female|wanita|human|manusia)/gi,
    label: 'Karakter Utama / Hero',
    keywords: ['character', 'karakter', 'pria', 'male', 'hero', 'player', 'human', 'person', 'knight', 'warrior', 'avatar', 'anime'],
  },
  {
    category: 'character',
    regex: /(\d+)?\s*(?:npc|warga|pejalan\s*kaki|pedestrian|penduduk|enemy|musuh|villain|soldier|tentara|monster|boss|bos|dragon|naga|zombie|ghost|hantu|goblin|skeleton|slime|robot|mech)/gi,
    label: 'NPC / Musuh / Monster',
    keywords: ['npc', 'character', 'karakter', 'warga', 'civilian', 'pedestrian', 'human', 'enemy', 'monster', 'boss', 'zombie', 'robot', 'skeleton', 'dragon'],
  },
  {
    category: 'vehicle',
    regex: /(\d+)?\s*(?:mobil|car|sedan|suv|truk|truck|bus|angkot|taxi|taksi|kendaraan|vehicle|pesawat|plane|aircraft|kapal|ship|boat|spaceship|helicopter)/gi,
    label: 'Mobil / Kendaraan',
    keywords: ['mobil', 'car', 'vehicle', 'kendaraan', 'sedan', 'suv', 'bus', 'truck', 'ship', 'plane', 'spaceship'],
  },
  {
    category: 'vehicle',
    regex: /(\d+)?\s*(?:motor|motorcycle|motorbike|sepeda\s*motor|ojol|scooter|matic)/gi,
    label: 'Motor / Kendaraan Roda 2',
    keywords: ['motor', 'motorcycle', 'motorbike', 'scooter', 'bike', 'vehicle', 'kendaraan'],
  },
  {
    category: 'architecture',
    regex: /(\d+)?\s*(?:bangunan|gedung|building|rumah|house|toko|shop|ruko|masjid|kantor|office|tower|pencakar\s*langit|kastil|castle|kuil|temple|dungeon|benteng|fortress|mansion)/gi,
    label: 'Bangunan / Arsitektur',
    keywords: ['building', 'bangunan', 'gedung', 'house', 'rumah', 'ruko', 'architecture', 'arsitektur', 'toko', 'castle', 'dungeon', 'temple', 'mansion'],
  },
  {
    category: 'environment',
    regex: /(\d+)?\s*(?:lingkungan\s*perkotaan|perkotaan|kota|urban|city|environment|alam|hutan|forest|jalan|road|street|taman|park|open\s*world|indonesia|pulau|island|gurun|desert|gunung|mountain|salju|snow|arena)/gi,
    label: 'Lingkungan / Environment / World',
    keywords: ['environment', 'urban', 'city', 'kota', 'perkotaan', 'road', 'street', 'jalan', 'indonesia', 'park', 'forest', 'island', 'arena', 'terrain'],
  },
  {
    category: 'weapon',
    regex: /(\d+)?\s*(?:senjata|weapon|gun|rifle|pistol|sword|pedang|keris|katana|bow|panah|axe|kapak|shield|perisai|staff|tongkat)/gi,
    label: 'Senjata / Perlengkapan',
    keywords: ['weapon', 'senjata', 'gun', 'sword', 'pedang', 'rifle', 'katana', 'bow', 'axe', 'shield'],
  },
  {
    category: 'prop',
    regex: /(\d+)?\s*(?:prop|tiang|lampu\s*jalan|lamp|kursi|chair|meja|table|pohon|tree|warung|gerobak|booth|sign|rambu|peti|chest|batu|rock|barrel|crate|coin|koin|kunci|key)/gi,
    label: 'Prop / Objek Dunia',
    keywords: ['prop', 'tree', 'pohon', 'lamp', 'lampu', 'warung', 'gerobak', 'chair', 'table', 'chest', 'rock', 'crate', 'barrel'],
  },
];

const ANIMATION_KEYWORDS: Array<{ regex: RegExp; canonical: string[] }> = [
  { regex: /\b(berjalan|jalan|walk|walking)\b/i, canonical: ['walk', 'walking', 'jalan', 'berjalan'] },
  { regex: /\b(berlari|lari|run|running|sprint)\b/i, canonical: ['run', 'running', 'sprint', 'lari', 'berlari'] },
  { regex: /\b(diam|idle|standing)\b/i, canonical: ['idle', 'stand'] },
  { regex: /\b(lompat|jump|jumping)\b/i, canonical: ['jump', 'jumping', 'lompat'] },
  { regex: /\b(mengemudi|drive|driving|kendarai)\b/i, canonical: ['drive', 'driving', 'ride'] },
  { regex: /\b(serang|attack|fight|pukul|tembak|shoot)\b/i, canonical: ['attack', 'fight', 'shoot', 'punch'] },
];

/**
 * Extracts structured 3D asset needs (categories, quantities, keywords, animations) from a natural-language game prompt.
 */
export function parseAssetRequirementsFromPrompt(prompt: string): AssetRequirementItem[] {
  const text = (prompt || '').trim();
  if (!text) return [];

  const requiredAnimations = new Set<string>();
  for (const a of ANIMATION_KEYWORDS) {
    if (a.regex.test(text)) {
      requiredAnimations.add(a.canonical[0]);
    }
  }
  const animList = Array.from(requiredAnimations);

  const items: AssetRequirementItem[] = [];
  const seenKeys = new Set<string>();

  for (const pat of REQUIREMENT_PATTERNS) {
    pat.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pat.regex.exec(text)) !== null) {
      const qtyRaw = match[1] ? parseInt(match[1], 10) : 1;
      const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(qtyRaw, 500) : 1;
      const key = `${pat.category}:${pat.label}`;
      if (seenKeys.has(key)) {
        const existing = items.find((i) => `${i.category}:${i.label}` === key);
        if (existing && qty > existing.quantity) existing.quantity = qty;
        continue;
      }
      seenKeys.add(key);

      // Extract extra locale/theme keywords present in the prompt
      const extraKeywords: string[] = [];
      if (/indonesia|jakarta|bandung|bali|nusantara|ruko|angkot|ojol|warung/i.test(text)) {
        extraKeywords.push('indonesia');
      }
      if (/low\s*poly|lowpoly/i.test(text)) extraKeywords.push('lowpoly');
      if (/realistic|realistis|pbr/i.test(text)) extraKeywords.push('realistic');
      if (/sci[\s-]?fi|cyber|futuristic/i.test(text)) extraKeywords.push('scifi');

      items.push({
        id: `req_${items.length + 1}_${pat.category}`,
        label: pat.label,
        category: pat.category,
        quantity: qty,
        keywords: Array.from(new Set([...pat.keywords, ...extraKeywords])),
        requiredAnimations: pat.category === 'character' ? animList : [],
      });
    }
  }

  if (items.length === 0) {
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .slice(0, 12);

    const pushFallback = (category: AssetCategory, label: string, kws: string[]) => {
      items.push({
        id: `req_${items.length + 1}_${category}`,
        label,
        category,
        quantity: 1,
        keywords: Array.from(new Set([...kws, ...tokens])),
        requiredAnimations: category === 'character' ? animList : [],
      });
    };

    if (/racing|balap|drift|driving/i.test(text)) {
      pushFallback('vehicle', 'Kendaraan Utama', ['car', 'vehicle', 'racing', 'mobil']);
      pushFallback('environment', 'Lintasan / Environment', ['road', 'track', 'city', 'environment']);
    } else if (/shooter|fps|perang|battle/i.test(text)) {
      pushFallback('character', 'Karakter / Prajurit', ['character', 'soldier', 'enemy', 'hero']);
      pushFallback('weapon', 'Senjata Utama', ['weapon', 'gun', 'rifle']);
      pushFallback('prop', 'Prop Arena', ['prop', 'crate', 'cover']);
    } else {
      pushFallback('character', 'Karakter Utama / NPC', ['character', 'hero', 'player', 'npc']);
      pushFallback('environment', 'Lingkungan / Dunia 3D', ['environment', 'terrain', 'world', 'nature']);
      pushFallback('prop', 'Prop / Objek Dunia', ['prop', 'tree', 'rock', 'lamp']);
    }
  }

  return items;
}

function isAuthorizedFileReference(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.includes('..') || clean.includes('\0')) return false;
  if (/^https:\/\//i.test(clean)) return true;
  if (
    /^\/assets\//i.test(clean) ||
    /^\/storage\//i.test(clean) ||
    /^\/api\/asset-library\/files\//i.test(clean) ||
    /^\/api\/asia-assets\/files\//i.test(clean) ||
    /^\/api\/global-vehicles\/files\//i.test(clean)
  ) {
    return true;
  }
  return false;
}

function evaluateLicense(licenseRaw: string): { commercialAllowed: boolean; normalized: string } {
  const normalized = (licenseRaw || 'Unknown').trim();
  const lower = normalized.toLowerCase();
  const restricted = lower.includes('unknown') || lower.includes('nc') || lower.includes('non-commercial') || lower.includes('proprietary-restricted');
  return { commercialAllowed: !restricted, normalized };
}

function formatFallbackHint(category: AssetCategory, label: string): string {
  switch (category) {
    case 'character':
      return `Gunakan prosedur karakter humanoid articulated Three.js (skeleton + rig procedural idle/walk/run) untuk "${label}" hingga asset Valid ditambahkan ke katalog internal.`;
    case 'vehicle':
      return `Gunakan model kendaraan PBR procedural modular Three.js (bodi, kaca reflektif, roda berputar, lampu) untuk "${label}" sebagai fallback offline.`;
    case 'architecture':
      return `Gunakan generator bangunan urban modular PBR procedural Three.js (fasad, jendela emissive malam, atap, variasi tinggi) untuk "${label}".`;
    case 'environment':
      return `Gunakan generator procedural terrain/jalan aspal, trotoar, vegetasi instanced, dan skybox atmosfer Three.js untuk "${label}".`;
    case 'weapon':
      return `Gunakan model senjata procedural PBR detail tinggi di Three.js untuk "${label}".`;
    default:
      return `Gunakan prop procedural PBR instanced di Three.js untuk "${label}" (tanpa mengunduh aset dari internet).`;
  }
}

/**
 * Internal NGEEVIBE AI Builder Asset Retrieval Service.
 * Strictly reads ONLY from the supplied internal catalog database.
 * NEVER fabricates URLs, NEVER selects failed/unsafe assets, NEVER downloads from the internet.
 */
export function retrieveAssetsForGamePrompt(params: {
  prompt: string;
  runtime?: TargetGameRuntime;
  catalog: RetrievableAssetRecord[];
  maxMatchesPerRequirement?: number;
}): AssetManifest {
  const runtime: TargetGameRuntime = params.runtime || 'threejs-3d';
  const maxMatches = params.maxMatchesPerRequirement ?? 5;
  const requirements = parseAssetRequirementsFromPrompt(params.prompt);
  const allowedFormats = RUNTIME_FORMAT_PRIORITY[runtime] || RUNTIME_FORMAT_PRIORITY['threejs-3d'];

  const rejectedAssetIds: string[] = [];
  const eligibleCatalog: RetrievableAssetRecord[] = [];

  for (const asset of params.catalog) {
    const status = String(asset.validationStatus || '').toLowerCase();
    // STRICT RULE: Never take failed, pending, or processing assets; never take unauthorized paths or fake URLs.
    if (status === 'failed' || status === 'pending' || status === 'processing') {
      rejectedAssetIds.push(asset.id);
      continue;
    }
    if (!isAuthorizedFileReference(asset.fileUrl)) {
      rejectedAssetIds.push(asset.id);
      continue;
    }
    if (!allowedFormats.includes(asset.format)) {
      continue;
    }
    eligibleCatalog.push(asset);
  }

  const validAssetsAvailable = eligibleCatalog.filter(
    (a) => a.validationStatus === 'valid' || a.validationStatus === 'validated'
  ).length;

  const resolvedAssets: AssetManifestEntry[] = [];
  const missingAssets: MissingAssetReport[] = [];
  let satisfiedRequirements = 0;
  let partialRequirements = 0;
  let missingRequirements = 0;

  for (const req of requirements) {
    const candidates = eligibleCatalog
      .map((asset) => {
        let score = 0;
        const reasons: string[] = [];

        // 1. Category match (strongest signal)
        if (asset.category === req.category) {
          score += 50;
          reasons.push(`kategori:${asset.category}`);
        } else {
          return { asset, score: 0, reasons };
        }

        // 2. Name, description, and tags match
        const haystack = [
          asset.name,
          asset.description || '',
          ...(Array.isArray(asset.tags) ? asset.tags : []),
        ]
          .join(' ')
          .toLowerCase();

        let keywordHits = 0;
        for (const kw of req.keywords) {
          if (haystack.includes(kw.toLowerCase())) {
            keywordHits++;
            reasons.push(`tag:${kw}`);
          }
        }
        score += Math.min(keywordHits * 10, 40);

        // 3. Validation status priority: valid/validated > warning
        if (asset.validationStatus === 'valid' || asset.validationStatus === 'validated') {
          score += 30;
          reasons.push('status:valid');
        } else if (asset.validationStatus === 'warning') {
          score += 5;
          reasons.push('status:warning');
        }

        // 4. Runtime format match priority
        const fmtIdx = allowedFormats.indexOf(asset.format);
        if (fmtIdx !== -1) {
          score += Math.max(0, 15 - fmtIdx * 3);
          reasons.push(`format:${asset.format}`);
        }

        // 5. License check
        const lic = evaluateLicense(asset.license);
        if (lic.commercialAllowed) {
          score += 10;
          reasons.push(`license:${lic.normalized}`);
        }

        // 6. Animation references check
        const clips = asset.validationReport?.animationClips || [];
        const matchedAnims: string[] = [];
        for (const reqAnim of req.requiredAnimations) {
          const animDef = ANIMATION_KEYWORDS.find((k) => k.canonical[0] === reqAnim);
          const found = clips.find((c) => {
            const cl = c.toLowerCase();
            return animDef ? animDef.canonical.some((syn) => cl.includes(syn)) : cl.includes(reqAnim);
          });
          if (found) matchedAnims.push(found);
        }
        if (matchedAnims.length > 0) {
          score += matchedAnims.length * 8;
          reasons.push(`anim:${matchedAnims.join(',')}`);
        }

        return { asset, score, reasons };
      })
      .filter((c) => c.score >= 50)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxMatches);

    if (candidates.length === 0) {
      missingRequirements++;
      missingAssets.push({
        requirementId: req.id,
        label: req.label,
        category: req.category,
        requestedQuantity: req.quantity,
        matchedCount: 0,
        reason: `Tidak ditemukan asset kategori "${req.category}" berstatus Valid/Warning dengan path terotorisasi di database internal.`,
        recommendedFallback: formatFallbackHint(req.category, req.label),
      });
      continue;
    }

    for (const c of candidates) {
      const lic = evaluateLicense(c.asset.license);
      resolvedAssets.push({
        requirementId: req.id,
        requirementLabel: req.label,
        requestedQuantity: req.quantity,
        assetId: c.asset.id,
        name: c.asset.name,
        category: c.asset.category,
        fileReference: c.asset.fileUrl,
        format: c.asset.format,
        materialReferences: (c.asset.validationReport?.materials || []).map((m) => m.name),
        animationReferences: c.asset.validationReport?.animationClips || [],
        licenseMetadata: {
          license: lic.normalized,
          source: c.asset.source || 'Internal NgeeVibe Library',
          attribution: c.asset.attribution || '',
          commercialAllowed: lic.commercialAllowed,
        },
        validationStatus: c.asset.validationStatus === 'validated' ? 'valid' : c.asset.validationStatus,
        matchScore: c.score,
        matchReasons: c.reasons,
      });
    }

    // Check animation or quantity coverage
    const hasAllRequestedAnims =
      req.requiredAnimations.length === 0 ||
      req.requiredAnimations.every((anim) => {
        const synDef = ANIMATION_KEYWORDS.find((k) => k.canonical[0] === anim);
        return candidates.some((c) =>
          (c.asset.validationReport?.animationClips || []).some((clip) =>
            synDef ? synDef.canonical.some((s) => clip.toLowerCase().includes(s)) : clip.toLowerCase().includes(anim)
          )
        );
      });

    if (candidates.length >= Math.min(req.quantity, 1) && hasAllRequestedAnims) {
      satisfiedRequirements++;
    } else {
      partialRequirements++;
      missingAssets.push({
        requirementId: req.id,
        label: req.label,
        category: req.category,
        requestedQuantity: req.quantity,
        matchedCount: candidates.length,
        reason: hasAllRequestedAnims
          ? `Tersedia ${candidates.length} variasi model di database untuk kebutuhan ${req.quantity} unit (dapat di-instance/variasikan).`
          : `Model tersedia, namun clip animasi yang diminta (${req.requiredAnimations.join(', ')}) belum lengkap.`,
        recommendedFallback: formatFallbackHint(req.category, req.label),
      });
    }
  }

  return {
    runtime,
    prompt: params.prompt,
    requirements,
    resolvedAssets,
    missingAssets,
    rejectedAssetIds: Array.from(new Set(rejectedAssetIds)),
    stats: {
      totalRequestedRequirements: requirements.length,
      satisfiedRequirements,
      partialRequirements,
      missingRequirements,
      totalCatalogScanned: params.catalog.length,
      validAssetsAvailable,
      rejectedFailedOrUnsafe: rejectedAssetIds.length,
    },
    generatedAt: Date.now(),
  };
}

/**
 * Formats an AssetManifest as compact, grounded instructions for the AI Game Builder system/user prompt.
 */
export function formatAssetManifestForAiBuilder(manifest: AssetManifest): string {
  if (!manifest || (manifest.resolvedAssets.length === 0 && manifest.missingAssets.length === 0)) {
    return '';
  }

  const lines: string[] = [
    '=== NGEEVIBE INTERNAL 3D ASSET MANIFEST (PHASE 4) ===',
    `Runtime target: ${manifest.runtime}`,
    `Total kebutuhan terdeteksi: ${manifest.stats.totalRequestedRequirements} | Terpenuhi: ${manifest.stats.satisfiedRequirements} | Sebagian: ${manifest.stats.partialRequirements} | Belum tersedia: ${manifest.stats.missingRequirements}`,
    '',
    'ATURAN WAJIB ASSET:',
    '- Gunakan HANYA fileReference resmi di bawah ini untuk model 3D eksternal.',
    '- DILARANG mengarang URL file palsu atau mengunduh asset otomatis dari internet.',
    '- DILARANG menggunakan asset yang gagal validasi.',
    '- Untuk kategori yang tidak tersedia, gunakan fallback procedural PBR Three.js yang dijelaskan di bawah.',
  ];

  if (manifest.resolvedAssets.length > 0) {
    lines.push('', 'ASSET INTERNAL TERVERIFIKASI (Gunakan GLTFLoader + dispose saat unmount):');
    for (const a of manifest.resolvedAssets.slice(0, 20)) {
      lines.push(
        `- [${a.assetId}] ${a.name} (${a.category}, ${a.format.toUpperCase()}, status=${a.validationStatus}, qty=${a.requestedQuantity})` +
          ` | ref=${a.fileReference}` +
          (a.materialReferences.length ? ` | mat=[${a.materialReferences.join(', ')}]` : '') +
          (a.animationReferences.length ? ` | anim=[${a.animationReferences.join(', ')}]` : '') +
          ` | lisensi=${a.licenseMetadata.license}`
      );
    }
  }

  if (manifest.missingAssets.length > 0) {
    lines.push('', 'KEBUTUHAN BELUM TERSEDIA / FALLBACK PROCEDURAL:');
    for (const m of manifest.missingAssets) {
      lines.push(`- ${m.label} (${m.category}, req=${m.requestedQuantity}, matched=${m.matchedCount}): ${m.reason} Fallback: ${m.recommendedFallback}`);
    }
  }

  lines.push('=== END ASSET MANIFEST ===');
  return lines.join('\n');
}
