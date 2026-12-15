import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { localDjEngine } from '@/audio/localDjEngine';
import { useSettingsStore } from '@/store/useSettingsStore';
import { isWebGLAvailable } from './webglSupport';

interface VisualizerStageSceneProps {
  className?: string;
}

export const VisualizerStageScene: React.FC<VisualizerStageSceneProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const {
    visualizerTheme,
    visualIntensity,
    qualityPreset,
    reducedMotion,
    cameraAutoOrbit,
    mobileQualityMode,
    activeEngine,
    activeEnginePlaying,
  } = useSettingsStore();

  const settingsRef = useRef({
    visualizerTheme,
    visualIntensity,
    reducedMotion,
    cameraAutoOrbit,
    activeEngine,
    activeEnginePlaying,
  });
  settingsRef.current = {
    visualizerTheme,
    visualIntensity,
    reducedMotion,
    cameraAutoOrbit,
    activeEngine,
    activeEnginePlaying,
  };

  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglOk(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const effectiveQuality = mobileQualityMode && qualityPreset === 'high' ? 'medium' : qualityPreset;
    const maxDpr = effectiveQuality === 'low' ? 1 : effectiveQuality === 'medium' ? 1.4 : 1.8;
    const barCount = effectiveQuality === 'low' ? 24 : effectiveQuality === 'medium' ? 36 : 48;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: effectiveQuality !== 'low',
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070707);
    scene.fog = new THREE.FogExp2(0x070707, 0.035);

    const camera = new THREE.PerspectiveCamera(
      52,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      120
    );
    camera.position.set(0, 3.8, 12);

    const ambient = new THREE.AmbientLight(0xffffff, 0.38);
    scene.add(ambient);

    const spotA = new THREE.PointLight(0x8b5cf6, 35, 36);
    spotA.position.set(-6, 7, 5);
    scene.add(spotA);

    const spotB = new THREE.PointLight(0xc8ff00, 35, 36);
    spotB.position.set(6, 7, 5);
    scene.add(spotB);

    // Shared Floor Grid
    const gridHelper = new THREE.GridHelper(44, 34, 0xc8ff00, 0x1a1a1a);
    gridHelper.position.y = -2.2;
    scene.add(gridHelper);

    // 1. NEON STAGE GROUP (DJ Console + Spectrum Towers + Laser Cones)
    const neonStageGroup = new THREE.Group();
    scene.add(neonStageGroup);

    const consoleDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.55, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0f1221, metalness: 0.78, roughness: 0.25 })
    );
    consoleDeck.position.set(0, -1.65, 1.2);
    neonStageGroup.add(consoleDeck);

    const platterL = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 12, 32),
      new THREE.MeshBasicMaterial({ color: 0xc8ff00 })
    );
    platterL.rotation.x = Math.PI / 2;
    platterL.position.set(-1.35, -1.34, 1.2);
    neonStageGroup.add(platterL);

    const platterR = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 12, 32),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6 })
    );
    platterR.rotation.x = Math.PI / 2;
    platterR.position.set(1.35, -1.34, 1.2);
    neonStageGroup.add(platterR);

    const stageBars: THREE.Mesh[] = [];
    const barGeo = new THREE.BoxGeometry(0.28, 1, 0.28);
    for (let i = 0; i < barCount; i++) {
      const t = i / barCount;
      const color = t < 0.45 ? 0xc8ff00 : t < 0.78 ? 0xffffff : 0x8b5cf6;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.7,
      });
      const bar = new THREE.Mesh(barGeo, mat);
      const angle = (i / barCount) * Math.PI * 1.4 - Math.PI * 0.7;
      const radius = 6.2;
      bar.position.set(Math.sin(angle) * radius, -1.7, -Math.cos(angle) * radius + 1.5);
      neonStageGroup.add(bar);
      stageBars.push(bar);
    }

    const laserGeo = new THREE.CylinderGeometry(0.03, 0.5, 14, 12, 1, true);
    const lasers: THREE.Mesh[] = [];
    [-4.5, -1.8, 1.8, 4.5].forEach((x, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xc8ff00 : 0x8b5cf6,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(laserGeo, mat);
      beam.position.set(x, 4.5, -4);
      neonStageGroup.add(beam);
      lasers.push(beam);
    });

    // 2. CYBER TUNNEL GROUP
    const cyberTunnelGroup = new THREE.Group();
    scene.add(cyberTunnelGroup);
    const tunnelRings: THREE.Mesh[] = [];
    const tunnelGeo = new THREE.TorusGeometry(3.4, 0.055, 10, 6);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xc8ff00 : 0xffffff,
        transparent: true,
        opacity: 0.72,
      });
      const ring = new THREE.Mesh(tunnelGeo, mat);
      ring.position.z = -i * 2.6 + 6;
      cyberTunnelGroup.add(ring);
      tunnelRings.push(ring);
    }

    // 3. COSMIC UNIVERSE GROUP
    const cosmicGroup = new THREE.Group();
    scene.add(cosmicGroup);
    const coreGeo = new THREE.IcosahedronGeometry(1.75, 2);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.75,
      wireframe: true,
    });
    const cosmicCore = new THREE.Mesh(coreGeo, coreMat);
    cosmicGroup.add(cosmicCore);

    const orbitRings: THREE.Mesh[] = [];
    [2.7, 3.6, 4.5].forEach((r, idx) => {
      const oGeo = new THREE.TorusGeometry(r, 0.035, 10, 64);
      const oMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xc8ff00 : idx === 1 ? 0x8b5cf6 : 0xf59e0b,
        transparent: true,
        opacity: 0.65,
      });
      const oRing = new THREE.Mesh(oGeo, oMat);
      oRing.rotation.x = 0.6 + idx * 0.45;
      cosmicGroup.add(oRing);
      orbitRings.push(oRing);
    });

    const starCount = effectiveQuality === 'low' ? 300 : effectiveQuality === 'medium' ? 700 : 1200;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 38;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 24;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    const starField = new THREE.Points(starGeo, starMat);
    cosmicGroup.add(starField);

    // 4. WAVE UNIVERSE GROUP
    const waveGroup = new THREE.Group();
    scene.add(waveGroup);
    const waveCols = effectiveQuality === 'low' ? 24 : 36;
    const waveRows = effectiveQuality === 'low' ? 24 : 36;
    const wavePositions = new Float32Array(waveCols * waveRows * 3);
    const waveColors = new Float32Array(waveCols * waveRows * 3);
    const cCyan = new THREE.Color(0xc8ff00);
    const cViolet = new THREE.Color(0x8b5cf6);
    let ptr = 0;
    for (let x = 0; x < waveCols; x++) {
      for (let z = 0; z < waveRows; z++) {
        wavePositions[ptr * 3] = (x - waveCols / 2) * 0.55;
        wavePositions[ptr * 3 + 1] = -1.2;
        wavePositions[ptr * 3 + 2] = (z - waveRows / 2) * 0.55;
        const c = (x + z) % 2 === 0 ? cCyan : cViolet;
        waveColors[ptr * 3] = c.r;
        waveColors[ptr * 3 + 1] = c.g;
        waveColors[ptr * 3 + 2] = c.b;
        ptr++;
      }
    }
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePositions, 3));
    waveGeo.setAttribute('color', new THREE.BufferAttribute(waveColors, 3));
    const waveMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const wavePoints = new THREE.Points(waveGeo, waveMat);
    waveGroup.add(wavePoints);

    // 5. MINIMAL LIGHT ROOM GROUP
    const minimalGroup = new THREE.Group();
    scene.add(minimalGroup);
    const monoliths: THREE.Mesh[] = [];
    const monoGeo = new THREE.BoxGeometry(0.65, 5.5, 0.65);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.6,
        roughness: 0.2,
        emissive: i % 2 === 0 ? 0x8b5cf6 : 0xf59e0b,
        emissiveIntensity: 0.25,
      });
      const m = new THREE.Mesh(monoGeo, mat);
      const angle = (i / 8) * Math.PI * 2;
      m.position.set(Math.cos(angle) * 5.2, 0.55, Math.sin(angle) * 5.2);
      minimalGroup.add(m);
      monoliths.push(m);
    }

    // Pointer parallax
    let px = 0;
    let py = 0;
    const onPointerMove = (e: PointerEvent) => {
      px = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      py = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    let isVisible = true;
    const interObs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    interObs.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !isVisible) return;

      const s = settingsRef.current;
      const t = s.reducedMotion ? 0 : clock.getElapsedTime();
      const intensity = s.visualIntensity;

      // STRICT ENGINE SEPARATION:
      // Local Engine => real AnalyserNode frequency bands.
      // YouTube Engine or Idle => ambient time-based procedural curves only.
      let bass = 0.22 + Math.sin(t * 2.1) * 0.12;
      let mid = 0.2 + Math.cos(t * 1.5) * 0.1;
      let treble = 0.18 + Math.sin(t * 3.1) * 0.08;
      let bins: Uint8Array | null = null;

      if (s.activeEngine === 'local' && s.activeEnginePlaying) {
        const bands = localDjEngine.getFrequencyBands();
        bass = bands.bass;
        mid = bands.mid;
        treble = bands.treble;
        bins = bands.bins;
      }

      const b = bass * intensity;
      const m = mid * intensity;
      const tr = treble * intensity;

      // Theme visibility
      neonStageGroup.visible = s.visualizerTheme === 'neon-stage';
      cyberTunnelGroup.visible = s.visualizerTheme === 'cyber-tunnel';
      cosmicGroup.visible = s.visualizerTheme === 'cosmic-universe';
      waveGroup.visible = s.visualizerTheme === 'wave-universe';
      minimalGroup.visible = s.visualizerTheme === 'minimal-light-room';

      scene.background = new THREE.Color(
        s.visualizerTheme === 'minimal-light-room' ? 0x0b0b0e : 0x070707
      );

      if (neonStageGroup.visible) {
        platterL.rotation.z = t * 1.5;
        platterR.rotation.z = -t * 1.5;
        stageBars.forEach((bar, idx) => {
          const val = bins
            ? bins[Math.min(bins.length - 1, idx * 2)] / 255
            : 0.25 + 0.45 * Math.abs(Math.sin(t * 2.2 + idx * 0.35));
          const h = Math.max(0.25, val * 5.2 * intensity);
          bar.scale.y = h;
          bar.position.y = -2.2 + h * 0.5;
        });
        lasers.forEach((beam, idx) => {
          beam.rotation.z = Math.sin(t * 0.9 + idx) * (0.28 + b * 0.3);
          beam.rotation.x = Math.cos(t * 0.7 + idx) * 0.15;
        });
      }

      if (cyberTunnelGroup.visible) {
        tunnelRings.forEach((ring, idx) => {
          ring.position.z += (0.08 + b * 0.25) * (s.reducedMotion ? 0 : 1);
          if (ring.position.z > 9) ring.position.z = -38;
          ring.rotation.z = t * 0.35 + idx * 0.14;
          const sc = 1 + m * 0.35;
          ring.scale.set(sc, sc, 1);
        });
      }

      if (cosmicGroup.visible) {
        cosmicCore.rotation.y = t * 0.45;
        cosmicCore.rotation.x = t * 0.25;
        cosmicCore.scale.setScalar(1 + b * 0.55);
        orbitRings.forEach((r, i) => {
          r.rotation.z = t * (0.3 + i * 0.2);
          r.rotation.y = t * (0.2 - i * 0.1);
          r.scale.setScalar(1 + (i === 0 ? b : i === 1 ? m : tr) * 0.25);
        });
        starField.rotation.y = t * 0.05;
      }

      if (waveGroup.visible) {
        const posAttr = waveGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        let idx = 0;
        for (let x = 0; x < waveCols; x++) {
          for (let z = 0; z < waveRows; z++) {
            const dist = Math.hypot(x - waveCols / 2, z - waveRows / 2);
            const y =
              Math.sin(dist * 0.45 - t * 2.8) * (0.5 + b * 1.8) +
              Math.cos(x * 0.35 + t * 1.7) * (0.25 + m * 0.8);
            arr[idx * 3 + 1] = y - 0.6;
            idx++;
          }
        }
        posAttr.needsUpdate = true;
      }

      if (minimalGroup.visible) {
        monoliths.forEach((mono, idx) => {
          const factor = idx % 2 === 0 ? b : m;
          mono.scale.y = 0.7 + factor * 0.9;
          (mono.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2 + tr * 1.4;
        });
        minimalGroup.rotation.y = t * 0.12;
      }

      // Camera choreography
      if (s.cameraAutoOrbit && !s.reducedMotion) {
        camera.position.x = Math.sin(t * 0.22) * 2.6 + px * 1.2;
        camera.position.y = 3.2 + Math.sin(t * 0.3) * 0.6 - py * 0.8;
        camera.position.z = 11.2 + Math.cos(t * 0.18) * 1.2;
      } else {
        camera.position.x = px * 1.4;
        camera.position.y = 3.2 - py * 0.8;
        camera.position.z = 11.5;
      }
      camera.lookAt(0, 0, 0);

      spotA.intensity = 28 + b * 40;
      spotB.intensity = 28 + tr * 40;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObs.disconnect();
      interObs.disconnect();

      [
        barGeo,
        laserGeo,
        tunnelGeo,
        coreGeo,
        starGeo,
        waveGeo,
        monoGeo,
      ].forEach((g) => g.dispose());
      [coreMat, starMat, waveMat].forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [qualityPreset, mobileQualityMode]);

  // 2D Canvas WebGL Fallback
  useEffect(() => {
    if (webglOk) return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const w = (canvas.width = canvas.clientWidth);
      const h = (canvas.height = canvas.clientHeight);
      ctx.fillStyle = '#06060b';
      ctx.fillRect(0, 0, w, h);

      const s = settingsRef.current;
      const t = s.reducedMotion ? 0 : now * 0.002;
      let energy = 0.35 + Math.sin(t * 2) * 0.15;
      if (s.activeEngine === 'local' && s.activeEnginePlaying) {
        energy = localDjEngine.getFrequencyBands().overall;
      }

      const bars = 32;
      const barW = Math.max(4, w / (bars * 1.5));
      for (let i = 0; i < bars; i++) {
        const amp = Math.abs(Math.sin(t + i * 0.3)) * energy * s.visualIntensity;
        const barH = Math.max(12, amp * h * 0.65);
        ctx.fillStyle = i % 2 === 0 ? '#c8ff00' : '#8b5cf6';
        ctx.fillRect(i * (barW * 1.45) + 20, h * 0.8 - barH, barW, barH);
      }
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [webglOk]);

  if (!webglOk) {
    return (
      <div className={`relative h-full w-full ${className}`}>
        <canvas ref={fallbackCanvasRef} className="h-full w-full" />
        <div className="absolute bottom-3 left-3 rounded-full bg-slate-900/80 px-3 py-1 text-xs text-amber-300">
          2D Fallback Mode (WebGL unavailable)
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={`h-full w-full ${className}`} />;
};
