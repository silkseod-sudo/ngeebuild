import { useEffect, useRef, useState } from 'react';
import { Game3DEngine, type Mode3D } from './game/engine3d';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Game3DEngine | null>(null);
  const [hud, setHud] = useState<{ mode: Mode3D; score: number; health: number; level: number }>({
    mode: 'title',
    score: 0,
    health: 100,
    level: 1,
  });

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new Game3DEngine(mountRef.current, setHud);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-white">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute top-3 left-3 flex gap-3 text-xs font-mono bg-slate-900/85 px-3 py-1.5 rounded-lg">
        <span>Skor: {hud.score}</span>
        <span>Health: {hud.health}</span>
        <span>Level: {hud.level}</span>
      </div>
      {hud.mode === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-3">
          <h1 className="text-2xl font-bold">Crystal Arena 3D</h1>
          <button type="button" onClick={() => engineRef.current?.start()} className="px-5 py-2.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold">
            Mulai Game 3D
          </button>
        </div>
      )}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-3">
          <button type="button" onClick={() => engineRef.current?.resume()} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold">Lanjut</button>
          <button type="button" onClick={() => engineRef.current?.restart()} className="px-4 py-2 rounded-lg bg-slate-700 text-white">Restart</button>
        </div>
      )}
      {hud.mode === 'playing' && (
        <div className="absolute bottom-4 left-4 flex gap-2">
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(-1, 0)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Kiri</button>
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(0, -1)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Maju</button>
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(1, 0)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Kanan</button>
        </div>
      )}
    </div>
  );
}