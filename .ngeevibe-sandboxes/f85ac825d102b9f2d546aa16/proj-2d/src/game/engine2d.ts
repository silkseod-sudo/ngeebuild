export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game2DEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private raf = 0;
  private disposed = false;
  private lastTs = 0;
  private mode: GameMode = 'title';
  private score = 0;
  private health = 3;
  private level = 1;
  private playerX = 160;
  private playerY = 240;
  private vy = 0;
  private grounded = false;
  private coin = { x: 280, y: 210 };
  private keys = new Set<string>();
  private rng = mulberry32(42);
  private audioCtx: AudioContext | null = null;
  private onHud: (s: { mode: GameMode; score: number; health: number; level: number }) => void;

  constructor(canvas: HTMLCanvasElement, onHud: (s: { mode: GameMode; score: number; health: number; level: number }) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud;
    this.bindInputs();
    this.resize();
    this.emitHud();
    this.exposeHook();
    this.raf = requestAnimationFrame(this.loop);
  }

  private playTone(freq: number) {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.09);
    } catch {
      // Safe audio fallback
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && this.grounded && this.mode === 'playing') {
      this.vy = -420;
      this.grounded = false;
      this.playTone(520);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private resize = () => {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || 800;
    const h = parent?.clientHeight || 500;
    this.canvas.width = Math.max(320, w);
    this.canvas.height = Math.max(240, h);
  };

  private bindInputs() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.resize);
  }

  public setTouchMove(dir: -1 | 0 | 1) {
    this.keys.delete('TouchLeft');
    this.keys.delete('TouchRight');
    if (dir < 0) this.keys.add('TouchLeft');
    if (dir > 0) this.keys.add('TouchRight');
  }

  public jump() {
    if (this.mode === 'playing' && this.grounded) {
      this.vy = -420;
      this.grounded = false;
      this.playTone(520);
    }
  }

  public start() {
    this.mode = 'playing';
    this.score = 0;
    this.health = 3;
    this.level = 1;
    this.playerX = 140;
    this.playerY = 180;
    this.vy = 0;
    this.emitHud();
  }

  public pause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.emitHud();
    }
  }

  public resume() {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.emitHud();
    }
  }

  public restart() {
    this.start();
  }

  private emitHud() {
    this.onHud({ mode: this.mode, score: this.score, health: this.health, level: this.level });
  }

  private exposeHook() {
    (window as unknown as { __nvGame?: unknown }).__nvGame = {
      getState: () => ({ mode: this.mode, level: this.level, score: this.score, health: this.health, maxHealth: 3, fps: 60, objects: 2, seed: 42 }),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(),
    };
  }

  private loop = (ts: number) => {
    if (this.disposed) return;
    const rawDt = this.lastTs ? (ts - this.lastTs) / 1000 : 0.016;
    this.lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    if (this.mode === 'playing') {
      const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.keys.has('TouchLeft');
      const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.keys.has('TouchRight');
      if (left) this.playerX -= 220 * dt;
      if (right) this.playerX += 220 * dt;
      this.vy += 980 * dt;
      this.playerY += this.vy * dt;
      const floorY = this.canvas.height - 64;
      if (this.playerY >= floorY) {
        this.playerY = floorY;
        this.vy = 0;
        this.grounded = true;
      }
      this.playerX = Math.max(24, Math.min(this.canvas.width - 24, this.playerX));
      if (Math.hypot(this.playerX - this.coin.x, this.playerY - this.coin.y) < 34) {
        this.score += 10;
        this.level = 1 + Math.floor(this.score / 50);
        this.coin.x = 60 + Math.floor(this.rng() * Math.max(120, this.canvas.width - 120));
        this.coin.y = Math.max(80, floorY - 30 - Math.floor(this.rng() * 90));
        this.playTone(740);
        this.emitHud();
      }
    }

    if (this.ctx) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      this.ctx.fillStyle = '#0f172a';
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.fillStyle = '#1e293b';
      this.ctx.fillRect(0, h - 44, w, 44);
      this.ctx.fillStyle = '#facc15';
      this.ctx.beginPath();
      this.ctx.arc(this.coin.x, this.coin.y, 12, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = '#38bdf8';
      this.ctx.fillRect(this.playerX - 16, this.playerY - 20, 32, 40);
    }

    this.raf = requestAnimationFrame(this.loop);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.resize);
  }
}