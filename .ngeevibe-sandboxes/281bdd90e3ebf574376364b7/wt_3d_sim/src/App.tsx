
        import { useEffect, useRef } from 'react';
        import * as THREE from 'three';
        export default function App() {
          const ref = useRef<HTMLDivElement | null>(null);
          useEffect(() => {
            if (!ref.current) return;
            const scene = new THREE.Scene();
            scene.fog = new THREE.FogExp2('#e6b892', 0.004);
            const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 500);
            const renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene.add(new THREE.DirectionalLight('#ffba73', 3.2));
            scene.add(new THREE.HemisphereLight('#7fb0e8', '#5c4d3c', 0.5));
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
            scene.add(mesh);
            const dt = Math.min(0.016, 0.05);
            mesh.position.x = THREE.MathUtils.damp(mesh.position.x, 1, 3, dt);
            window.addEventListener('webglcontextlost', (e) => e.preventDefault());
            (window as unknown as { __worldTaste?: unknown }).__worldTaste = { ready: Promise.resolve(true), cameras: ['hero'], setCamera() {} };
            (window as unknown as { __nvGame?: unknown }).__nvGame = { getState: () => ({ mode: 'playing', score: 0 }), pause: () => {}, resume: () => {}, restart: () => {} };
            try { localStorage.setItem('nv_game_save', '1'); } catch {}
            window.addEventListener('keydown', () => {});
            return () => renderer.dispose();
          }, []);
          return <div ref={ref} className="w-full h-full" />;
        }
      