import { useEffect, useRef, useState } from 'react';
import { Game2DEngine, type GameMode } from './game/engine2d';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Game2DEngine | null>(null);
  const [hud, setHud] = useState<{ mode: GameMode; score: number; health: number; level: number }>({
    mode: 'title',
    score: 0,
    health: 3,
    level: 1,
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new Game2DEngine(canvasRef.current, setHud);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-white">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute top-3 left-3 flex gap-3 text-xs font-mono bg-slate-900/80 px-3 py-1.5 rounded-lg">
        <span>Skor: {hud.score}</span>
        <span>Nyawa: {hud.health}</span>
        <span>Level: {hud.level}</span>
      </div>
      {hud.mode === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 gap-3">
          <h1 className="text-2xl font-bold">Sky Hopper 2D</h1>
          <button type="button" onClick={() => engineRef.current?.start()} className="px-5 py-2.5 rounded-lg bg-sky-500 text-slate-950 font-semibold">
            Mulai Game
          </button>
        </div>
      )}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 gap-3">
          <button type="button" onClick={() => engineRef.current?.resume()} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold">Lanjut</button>
          <button type="button" onClick={() => engineRef.current?.restart()} className="px-4 py-2 rounded-lg bg-slate-700 text-white">Restart</button>
        </div>
      )}
      {hud.mode === 'playing' && (
        <div className="absolute bottom-4 inset-x-4 flex justify-between pointer-events-auto">
          <div className="flex gap-2">
            <button type="button" onPointerDown={() => engineRef.current?.setTouchMove(-1)} onPointerUp={() => engineRef.current?.setTouchMove(0)} className="px-4 py-2 rounded-lg bg-slate-800/85">Kiri</button>
            <button type="button" onPointerDown={() => engineRef.current?.setTouchMove(1)} onPointerUp={() => engineRef.current?.setTouchMove(0)} className="px-4 py-2 rounded-lg bg-slate-800/85">Kanan</button>
          </div>
          <button type="button" onPointerDown={() => engineRef.current?.jump()} className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold">Lompat</button>
        </div>
      )}
    </div>
  );
}