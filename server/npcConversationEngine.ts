/**
 * NgeeVibe Advanced AI NPC Conversation & Voice Action System
 * Adapted from christos-antono/NPCTalk (MIT) architecture for Indonesian open-world games.
 * Features persona identity, regional slang, reputation-aware memory, anti-repetition,
 * allowlisted game actions, dialogue LRU cache, and offline/no-AI fallback.
 */

export type NpcEmotion =
  | 'neutral'
  | 'happy'
  | 'angry'
  | 'afraid'
  | 'surprised'
  | 'laughing'
  | 'suspicious';

export type NpcAction =
  | 'idle'
  | 'speak_gesture'
  | 'follow_player'
  | 'stop_following'
  | 'point_location'
  | 'laugh'
  | 'get_angry'
  | 'cower_fear'
  | 'step_back_surprise'
  | 'lead_to_landmark';

export interface NpcPersonaProfile {
  id: string;
  name: string;
  role: string;
  region: 'Jakarta' | 'Bandung' | 'Surabaya' | 'Bali';
  personality: string;
  speechStyle: string;
  localKnowledge: string[];
  voiceProfile: { lang: 'id-ID'; pitch: number; rate: number };
  baselineReputation: number;
}

export interface NpcConversationMemoryItem {
  timestamp: number;
  playerText: string;
  npcReply: string;
  emotion: NpcEmotion;
  action: NpcAction;
}

export interface NpcConversationResult {
  npcId: string;
  npcName: string;
  reply: string;
  emotion: NpcEmotion;
  action: NpcAction;
  reputation: number;
  reputationDelta: number;
  voiceProfile: NpcPersonaProfile['voiceProfile'];
  cacheHit: boolean;
  source: 'cache' | 'persona-fallback';
  suggestedLipSyncIntensity: number;
}

export const INDONESIAN_NPC_PERSONAS: readonly NpcPersonaProfile[] = [
  {
    id: 'bima-jakarta',
    name: 'Bang Bima',
    role: 'Mekanik Bengkel Kota',
    region: 'Jakarta',
    personality: 'Ceplas-ceplos, ramah kalau dihormati, cepat sewot kalau diancam, setia bantu kawan.',
    speechStyle: 'Bahasa Indonesia santai Jakarta (gue/lo, santai aja, gas, mantap jiwa).',
    localKnowledge: ['bengkel jalan sudirman', 'pom bensin selatan', 'markas balap malam', 'pasar lama'],
    voiceProfile: { lang: 'id-ID', pitch: 0.92, rate: 1.06 },
    baselineReputation: 15,
  },
  {
    id: 'neng-sari-bandung',
    name: 'Teh Sari',
    role: 'Barista Kopi Sudut Jalan',
    region: 'Bandung',
    personality: 'Hangat, ceria, suka becanda, observant sama gosip sekitar kota.',
    speechStyle: 'Bahasa Indonesia ramah Bandung (euy, sok atuh, santuy, punten).',
    localKnowledge: ['kedai kopi utara', 'taman alun-alun', 'toko buku tua', 'stasiun kereta'],
    voiceProfile: { lang: 'id-ID', pitch: 1.15, rate: 1.0 },
    baselineReputation: 25,
  },
  {
    id: 'cak-rudi-surabaya',
    name: 'Cak Rudi',
    role: 'Satpam Kawasan Pelabuhan',
    region: 'Surabaya',
    personality: 'Tegas, waspada, blak-blakan, sangat patuh aturan, hormat ke orang jujur.',
    speechStyle: 'Bahasa Indonesia lugas Surabaya (rek, aman aja, ojo macem-macem, gaspol).',
    localKnowledge: ['dermaga timur', 'gudang peti kemas', 'pos keamanan utama', 'jalan tol pelabuhan'],
    voiceProfile: { lang: 'id-ID', pitch: 0.85, rate: 1.02 },
    baselineReputation: 5,
  },
  {
    id: 'bli-made-bali',
    name: 'Bli Made',
    role: 'Pemandu Desa & Pantai',
    region: 'Bali',
    personality: 'Tenang, bijak, humoris halus, tahu semua jalur tersembunyi di pesisir.',
    speechStyle: 'Bahasa Indonesia santun hangat (bli, rahayu, santai dulu, mari saya antar).',
    localKnowledge: ['pantai tebing barat', 'pura tua', 'pasar seni', 'dermaga perahu'],
    voiceProfile: { lang: 'id-ID', pitch: 0.98, rate: 0.95 },
    baselineReputation: 30,
  },
];

interface SessionState {
  reputation: number;
  history: NpcConversationMemoryItem[];
  recentReplies: string[];
}

const sessionStore = new Map<string, SessionState>();
const dialogueCache = new Map<string, { reply: string; emotion: NpcEmotion; action: NpcAction }>();
const MAX_CACHE_SIZE = 128;

export function getNpcPersona(npcId: string): NpcPersonaProfile | null {
  return INDONESIAN_NPC_PERSONAS.find((p) => p.id === npcId) || null;
}

export function inferNpcActionAndEmotion(playerText: string): {
  emotion: NpcEmotion;
  action: NpcAction;
  reputationDelta: number;
} {
  const lower = String(playerText || '').toLowerCase();
  if (/\b(serang|tembak|hajar|awas|bunuh|ancam|mampus|rampok)\b/.test(lower)) {
    return { emotion: 'afraid', action: 'cower_fear', reputationDelta: -20 };
  }
  if (/\b(bodoh|goblok|anjing|brengsek|sialan|payah|bangsat)\b/.test(lower)) {
    return { emotion: 'angry', action: 'get_angry', reputationDelta: -12 };
  }
  if (/\b(berhenti|stop|tunggu\s*sini|diam\s*sini)\b/.test(lower)) {
    return { emotion: 'neutral', action: 'stop_following', reputationDelta: 0 };
  }
  if (/\b(ikut|ayo\s*ikut|temani|follow|bareng)\b/.test(lower)) {
    return { emotion: 'happy', action: 'follow_player', reputationDelta: 5 };
  }
  if (/\b(mana|dimana|tunjuk|arah|lokasi|jalan|tempat|antar)\b/.test(lower)) {
    return { emotion: 'neutral', action: 'point_location', reputationDelta: 4 };
  }
  if (/\b(lucu|haha|wkwk|becanda|ngelawak|kocak)\b/.test(lower)) {
    return { emotion: 'laughing', action: 'laugh', reputationDelta: 6 };
  }
  if (/\b(kaget|wah|serius|gila\s*sih|astaga|masa\s*sih)\b/.test(lower)) {
    return { emotion: 'surprised', action: 'step_back_surprise', reputationDelta: 2 };
  }
  if (/\b(makasih|terima\s*kasih|keren|mantap|hebat|tolong|halo|hai|permisi)\b/.test(lower)) {
    return { emotion: 'happy', action: 'speak_gesture', reputationDelta: 6 };
  }
  return { emotion: 'neutral', action: 'speak_gesture', reputationDelta: 0 };
}

function pickNonRepeating(candidates: string[], recent: string[]): string {
  const fresh = candidates.filter((c) => !recent.includes(c));
  const pool = fresh.length > 0 ? fresh : candidates;
  return pool[recent.length % pool.length];
}

function composePersonaFallbackReply(params: {
  persona: NpcPersonaProfile;
  emotion: NpcEmotion;
  action: NpcAction;
  reputation: number;
  recentReplies: string[];
}): string {
  const { persona, emotion, action, reputation, recentReplies } = params;
  const spot = persona.localKnowledge[recentReplies.length % persona.localKnowledge.length];
  const lowRep = reputation < -10;
  const tag =
    persona.region === 'Jakarta' ? 'bro' :
    persona.region === 'Bandung' ? 'euy' :
    persona.region === 'Surabaya' ? 'rek' : 'bli';

  if (emotion === 'afraid' || action === 'cower_fear') {
    return pickNonRepeating([
      `Eh santai ${tag}, jangan main ancam gitu dong! Gue cuma kerja di sini.`,
      `Waduh tahan emosi dulu ${tag}, ada masalah apa sih sebenarnya?`,
      `Jangan macem-macem ya, kalau ribut nanti petugas sekitar langsung turun!`,
    ], recentReplies);
  }
  if (emotion === 'angry' || action === 'get_angry') {
    return pickNonRepeating([
      `Heh, jaga omongan lo ya ${tag}! Ngomong baik-baik bisa kan?`,
      `Wah makin kurang ajar aja nih. Mending pergi sebelum suasana makin panas!`,
      `Gak usah kasar gitu ${tag}, gue juga punya harga diri.`,
    ], recentReplies);
  }
  if (action === 'follow_player') {
    return pickNonRepeating([
      `Siap ${tag}, ayo jalan! Gue ikutin dari belakang.`,
      `Gas! Tapi jangan lari kejauhan ya, nanti kehilangan jejak.`,
      `Oke, gue temenin dulu sementara sekitar sini aman.`,
    ], recentReplies);
  }
  if (action === 'stop_following') {
    return pickNonRepeating([
      `Oke siap, gue tunggu di sini aja ${tag}.`,
      `Sip, kalau butuh lagi tinggal panggil aja ya.`,
      `Baik, gue pantau area sini dulu.`,
    ], recentReplies);
  }
  if (action === 'point_location') {
    return pickNonRepeating([
      `Tuh ke arah ${spot} ${tag}, lurus terus habis itu belok di persimpangan.`,
      `Gampang! Dari sini lo lihat aja ke sana, deket kok sama ${spot}.`,
      `Kalau mau ke ${spot}, ikutin jalan utama biar gak muter-muter.`,
    ], recentReplies);
  }
  if (emotion === 'laughing' || action === 'laugh') {
    return pickNonRepeating([
      `Hahaha ada-ada aja lo ${tag}! Bikin suasana jadi cair.`,
      `Wkwk iya bener banget, jarang-jarang ada yang ngelawak di sini.`,
      `Hahaha mantap, bisa aja nyari hiburan di tengah kota.`,
    ], recentReplies);
  }
  if (emotion === 'surprised' || action === 'step_back_surprise') {
    return pickNonRepeating([
      `Astaga seriusan nih ${tag}? Kok baru denger sekarang gue!`,
      `Wah gila sih, pantesan dari tadi area ${spot} agak rame.`,
      `Waduh beneran? Coba ceritain lagi biar gak salah paham.`,
    ], recentReplies);
  }
  if (lowRep) {
    return pickNonRepeating([
      `Mau apa lagi sih? Cepat aja, gue lagi gak mood ngobrol lama.`,
      `Oh lo lagi... ngomong seperlunya aja ya ${tag}.`,
      `Jangan bikin onar lagi di sekitar ${spot}, ngerti?`,
    ], recentReplies);
  }
  return pickNonRepeating([
    `Halo ${tag}! Ada yang bisa dibantu? Sekitar ${spot} lagi lumayan rame nih.`,
    `Santai aja ${tag}, kalau butuh info atau bantuan di area sini tinggal tanya.`,
    `Mantap ketemu lagi ${tag}! Gimana kabarnya hari ini?`,
  ], recentReplies);
}

export function converseWithNpc(params: {
  playerId: string;
  npcId: string;
  playerText: string;
  useCache?: boolean;
}): NpcConversationResult {
  const persona = getNpcPersona(params.npcId) || INDONESIAN_NPC_PERSONAS[0];
  const cleanText = String(params.playerText || '').trim().slice(0, 300);
  const sessionKey = `${params.playerId}:${persona.id}`;
  const state = sessionStore.get(sessionKey) || {
    reputation: persona.baselineReputation,
    history: [],
    recentReplies: [],
  };

  const inferred = inferNpcActionAndEmotion(cleanText);
  const nextRep = Math.max(-100, Math.min(100, state.reputation + inferred.reputationDelta));

  const cacheKey = `${persona.id}:${nextRep < -10 ? 'low' : 'ok'}:${cleanText.toLowerCase()}`;
  const cached = params.useCache !== false ? dialogueCache.get(cacheKey) : undefined;
  let reply: string;
  let cacheHit = false;

  if (cached && !state.recentReplies.includes(cached.reply)) {
    reply = cached.reply;
    cacheHit = true;
  } else {
    reply = composePersonaFallbackReply({
      persona,
      emotion: inferred.emotion,
      action: inferred.action,
      reputation: nextRep,
      recentReplies: state.recentReplies,
    });
    if (dialogueCache.size >= MAX_CACHE_SIZE) {
      const oldest = dialogueCache.keys().next().value;
      if (oldest) dialogueCache.delete(oldest);
    }
    dialogueCache.set(cacheKey, {
      reply,
      emotion: inferred.emotion,
      action: inferred.action,
    });
  }

  state.reputation = nextRep;
  state.history.push({
    timestamp: Date.now(),
    playerText: cleanText,
    npcReply: reply,
    emotion: inferred.emotion,
    action: inferred.action,
  });
  if (state.history.length > 20) state.history.shift();
  state.recentReplies.push(reply);
  if (state.recentReplies.length > 6) state.recentReplies.shift();
  sessionStore.set(sessionKey, state);

  return {
    npcId: persona.id,
    npcName: persona.name,
    reply,
    emotion: inferred.emotion,
    action: inferred.action,
    reputation: nextRep,
    reputationDelta: inferred.reputationDelta,
    voiceProfile: persona.voiceProfile,
    cacheHit,
    source: cacheHit ? 'cache' : 'persona-fallback',
    suggestedLipSyncIntensity: inferred.emotion === 'angry' || inferred.emotion === 'laughing' ? 1.0 : 0.72,
  };
}

export function getNpcSessionHistory(playerId: string, npcId: string): NpcConversationMemoryItem[] {
  return sessionStore.get(`${playerId}:${npcId}`)?.history || [];
}

export function resetNpcSession(playerId: string, npcId: string) {
  sessionStore.delete(`${playerId}:${npcId}`);
}

/**
 * Emits a reusable browser/Three.js adapter module implementing Push-to-Talk,
 * Open-Mic (VAD), Indonesian Speech-to-Text, Web Speech TTS playback,
 * real-time Audio-to-Mouth lip-sync hook, and engine-agnostic NPC action dispatch.
 */
export function generateNpcConversationRuntimeModule(): { filePath: string; code: string } {
  const code = `export type NpcEmotion = 'neutral' | 'happy' | 'angry' | 'afraid' | 'surprised' | 'laughing' | 'suspicious';
export type NpcAction =
  | 'idle' | 'speak_gesture' | 'follow_player' | 'stop_following' | 'point_location'
  | 'laugh' | 'get_angry' | 'cower_fear' | 'step_back_surprise' | 'lead_to_landmark';

export interface NpcRuntimeAdapter {
  onSubtitle: (npcName: string, text: string, emotion: NpcEmotion) => void;
  onMouthOpenness: (npcId: string, value01: number) => void;
  onAction: (npcId: string, action: NpcAction, emotion: NpcEmotion) => void;
}

export interface MicOptions {
  mode: 'push-to-talk' | 'open-mic';
  lang?: string;
  onTranscript: (text: string) => void;
  onError?: (reason: string) => void;
}

type BrowserSpeechCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

export class NpcVoiceConversationClient {
  private readonly adapter: NpcRuntimeAdapter;
  private recognition: InstanceType<BrowserSpeechCtor> | null = null;
  private lipSyncTimer = 0;
  private disposed = false;

  constructor(adapter: NpcRuntimeAdapter) {
    this.adapter = adapter;
  }

  public startListening(opts: MicOptions): boolean {
    const win = window as unknown as {
      SpeechRecognition?: BrowserSpeechCtor;
      webkitSpeechRecognition?: BrowserSpeechCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      opts.onError?.('Speech-to-Text browser tidak tersedia; gunakan input teks sebagai fallback.');
      return false;
    }
    this.stopListening();
    const rec = new Ctor();
    rec.lang = opts.lang || 'id-ID';
    rec.continuous = opts.mode === 'open-mic';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const idx = event.results.length - 1;
      const transcript = event.results[idx]?.[0]?.transcript?.trim();
      if (transcript) opts.onTranscript(transcript);
    };
    rec.onerror = (ev) => opts.onError?.(ev.error || 'Mikrofon gagal dibaca.');
    try {
      rec.start();
      this.recognition = rec;
      return true;
    } catch {
      opts.onError?.('Izin mikrofon ditolak atau perangkat sedang sibuk.');
      return false;
    }
  }

  public stopListening(): void {
    try {
      this.recognition?.stop();
    } catch {
      // Ignore already stopped state
    }
    this.recognition = null;
  }

  public speakWithLipSync(params: {
    npcId: string;
    npcName: string;
    text: string;
    emotion: NpcEmotion;
    action: NpcAction;
    pitch?: number;
    rate?: number;
    intensity?: number;
  }): void {
    if (this.disposed) return;
    this.adapter.onSubtitle(params.npcName, params.text, params.emotion);
    this.adapter.onAction(params.npcId, params.action, params.emotion);

    const stopMouth = () => {
      if (this.lipSyncTimer) {
        window.clearInterval(this.lipSyncTimer);
        this.lipSyncTimer = 0;
      }
      this.adapter.onMouthOpenness(params.npcId, 0);
    };

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      stopMouth();
      return;
    }

    stopMouth();
    const intensity = Math.max(0.2, Math.min(1, params.intensity ?? 0.72));
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(params.text);
    utter.lang = 'id-ID';
    utter.pitch = params.pitch ?? 1.0;
    utter.rate = params.rate ?? 1.0;

    let phase = 0;
    utter.onstart = () => {
      this.lipSyncTimer = window.setInterval(() => {
        phase += 0.45;
        const openness = Math.abs(Math.sin(phase)) * (0.55 + 0.45 * Math.sin(phase * 0.37)) * intensity;
        this.adapter.onMouthOpenness(params.npcId, Math.max(0, Math.min(1, openness)));
      }, 45);
    };
    utter.onend = stopMouth;
    utter.onerror = stopMouth;
    synth.speak(utter);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopListening();
    if (this.lipSyncTimer) {
      window.clearInterval(this.lipSyncTimer);
      this.lipSyncTimer = 0;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Safe teardown
    }
  }
}
`;
  return { filePath: 'src/npc/NpcVoiceConversation.ts', code };
}
