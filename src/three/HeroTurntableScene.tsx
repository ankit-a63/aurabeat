import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useSettingsStore } from '@/store/useSettingsStore';
import { isWebGLAvailable } from './webglSupport';

interface HeroTurntableSceneProps {
  scrollProgress?: number; // 0..1
}

export const HeroTurntableScene: React.FC<HeroTurntableSceneProps> = ({ scrollProgress = 0 }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef(scrollProgress);
  scrollRef.current = scrollProgress;

  const { qualityPreset, reducedMotion, mobileQualityMode } = useSettingsStore();
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglOk(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const effectiveQuality = mobileQualityMode && qualityPreset === 'high' ? 'medium' : qualityPreset;
    const particleCount = effectiveQuality === 'low' ? 160 : effectiveQuality === 'medium' ? 420 : 800;
    const maxDpr = effectiveQuality === 'low' ? 1 : effectiveQuality === 'medium' ? 1.35 : 1.75;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: effectiveQuality !== 'low',
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglOk(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070707, 0.042);

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );
    camera.position.set(0, 3.3, 8.2);
    camera.lookAt(0, 0, 0);

    // Lighting
    const ambient = new THREE.AmbientLight(0xc8ff00, 0.35);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0xc8ff00, 26, 24);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);

    const violetLight = new THREE.PointLight(0x8b5cf6, 20, 26);
    violetLight.position.set(-4.5, 4, -2);
    scene.add(violetLight);

    const amberRim = new THREE.PointLight(0xc8ff00, 10, 18);
    amberRim.position.set(0, 2.2, -5);
    scene.add(amberRim);

    // Volumetric spotlight cones
    const coneGeo = new THREE.ConeGeometry(2.8, 9.5, 24, 1, true);
    const coneMatCyan = new THREE.MeshBasicMaterial({
      color: 0xc8ff00,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coneMatViolet = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coneLeft = new THREE.Mesh(coneGeo, coneMatViolet);
    coneLeft.position.set(-3.4, 3.2, -1.5);
    coneLeft.rotation.z = -0.35;
    scene.add(coneLeft);

    const coneRight = new THREE.Mesh(coneGeo, coneMatCyan);
    coneRight.position.set(3.4, 3.2, -1.5);
    coneRight.rotation.z = 0.35;
    scene.add(coneRight);

    // Main Turntable Assembly
    const turntableGroup = new THREE.Group();
    turntableGroup.rotation.x = 0.14;
    scene.add(turntableGroup);

    // Brushed dark deck base
    const baseGeo = new THREE.BoxGeometry(5.6, 0.34, 4.3);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x111320,
      metalness: 0.72,
      roughness: 0.28,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.24;
    turntableGroup.add(baseMesh);

    // Neon rim border around chassis
    const rimGeo = new THREE.BoxGeometry(5.68, 0.06, 4.38);
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.5 });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = -0.38;
    turntableGroup.add(rimMesh);

    // Platter cylinder
    const platterGeo = new THREE.CylinderGeometry(1.78, 1.84, 0.14, 48);
    const platterMat = new THREE.MeshStandardMaterial({
      color: 0x1f2437,
      metalness: 0.85,
      roughness: 0.2,
    });
    const platter = new THREE.Mesh(platterGeo, platterMat);
    platter.position.set(-0.4, 0, 0);
    turntableGroup.add(platter);

    // Vinyl disc group (rotates)
    const vinylGroup = new THREE.Group();
    vinylGroup.position.set(-0.4, 0.09, 0);
    turntableGroup.add(vinylGroup);

    const vinylGeo = new THREE.CylinderGeometry(1.68, 1.68, 0.04, 56);
    const vinylMat = new THREE.MeshStandardMaterial({
      color: 0x090a10,
      metalness: 0.45,
      roughness: 0.22,
    });
    const vinyl = new THREE.Mesh(vinylGeo, vinylMat);
    vinylGroup.add(vinyl);

    // Concentric neon vinyl grooves
    const grooveRadii = [0.75, 1.02, 1.28, 1.52];
    const grooveGeos: THREE.TorusGeometry[] = [];
    const grooveMats: THREE.MeshBasicMaterial[] = [];
    grooveRadii.forEach((r, idx) => {
      const g = new THREE.TorusGeometry(r, 0.008, 8, 56);
      const m = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0xc8ff00 : 0xffffff,
        transparent: true,
        opacity: idx % 2 === 0 ? 0.65 : 0.25,
      });
      const ring = new THREE.Mesh(g, m);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.025;
      vinylGroup.add(ring);
      grooveGeos.push(g);
      grooveMats.push(m);
    });

    // Center label + spindle
    const labelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.046, 36);
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0x3a4500,
      emissive: 0xc8ff00,
      emissiveIntensity: 0.35,
      metalness: 0.4,
      roughness: 0.35,
    });
    const label = new THREE.Mesh(labelGeo, labelMat);
    vinylGroup.add(label);

    // Strobe marker dot on label so rotation is visually crisp
    const markerGeo = new THREE.BoxGeometry(0.32, 0.052, 0.06);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xc8ff00 });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.position.set(0.24, 0.01, 0);
    vinylGroup.add(marker);

    // Tonearm assembly
    const tonearmPivot = new THREE.Group();
    tonearmPivot.position.set(2.05, 0.16, -1.25);
    turntableGroup.add(tonearmPivot);

    const pivotBaseGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.24, 24);
    const pivotBaseMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.18,
    });
    tonearmPivot.add(new THREE.Mesh(pivotBaseGeo, pivotBaseMat));

    const armGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.35, 12);
    const arm = new THREE.Mesh(armGeo, pivotBaseMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(-0.22, 0.1, 1.05);
    arm.rotation.z = 0.22;
    tonearmPivot.add(arm);

    const headGeo = new THREE.BoxGeometry(0.16, 0.08, 0.32);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xc8ff00,
      emissive: 0xc8ff00,
      emissiveIntensity: 0.65,
    });
    const headshell = new THREE.Mesh(headGeo, headMat);
    headshell.position.set(-0.5, 0.08, 2.18);
    headshell.rotation.y = 0.22;
    tonearmPivot.add(headshell);

    // Pitch fader & cue pads on right deck panel
    const faderTrackGeo = new THREE.BoxGeometry(0.12, 0.04, 1.35);
    const faderTrack = new THREE.Mesh(faderTrackGeo, new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    faderTrack.position.set(2.1, -0.05, 0.7);
    turntableGroup.add(faderTrack);

    const cuePadGeo = new THREE.BoxGeometry(0.32, 0.06, 0.32);
    const padColors = [0xc8ff00, 0x8b5cf6, 0xffffff, 0xc8ff00];
    const cuePads: THREE.Mesh[] = [];
    padColors.forEach((col, i) => {
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 });
      const pad = new THREE.Mesh(cuePadGeo, m);
      pad.position.set(1.55 + (i % 2) * 0.42, -0.05, 1.38 + Math.floor(i / 2) * 0.4);
      turntableGroup.add(pad);
      cuePads.push(pad);
    });

    // Floating 3D soundwave rings
    const waveRings: THREE.Mesh[] = [];
    const waveGeo = new THREE.TorusGeometry(2.6, 0.016, 10, 72);
    for (let i = 0; i < 3; i++) {
      const waveMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xc8ff00 : i === 1 ? 0xffffff : 0x8b5cf6,
        transparent: true,
        opacity: 0.3 - i * 0.06,
      });
      const ring = new THREE.Mesh(waveGeo, waveMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.35 + i * 0.28;
      ring.scale.setScalar(1 + i * 0.26);
      scene.add(ring);
      waveRings.push(ring);
    }

    // Floating atmospheric particles
    const posArray = new Float32Array(particleCount * 3);
    const colArray = new Float32Array(particleCount * 3);
    const c1 = new THREE.Color(0xc8ff00);
    const c2 = new THREE.Color(0xffffff);
    const c3 = new THREE.Color(0x8b5cf6);
    for (let i = 0; i < particleCount; i++) {
      posArray[i * 3] = (Math.random() - 0.5) * 20;
      posArray[i * 3 + 1] = (Math.random() - 0.3) * 10;
      posArray[i * 3 + 2] = (Math.random() - 0.5) * 16;
      const pick = i % 9 === 0 ? c3 : i % 2 === 0 ? c1 : c2;
      colArray[i * 3] = pick.r;
      colArray[i * 3 + 1] = pick.g;
      colArray[i * 3 + 2] = pick.b;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colArray, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.065,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Mouse parallax + visibility tracking
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;
    let isVisible = true;
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    const intersectionObs = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    intersectionObs.observe(container);

    const clock = new THREE.Clock();

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime();
      smoothMouseX += (targetMouseX - smoothMouseX) * 0.05;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.05;

      const sp = scrollRef.current;
      camera.position.x = smoothMouseX * 0.75 + Math.sin(elapsed * 0.25) * 0.22;
      camera.position.y = 3.25 - smoothMouseY * 0.45 - sp * 1.1;
      camera.position.z = 8.1 - sp * 1.8;
      camera.lookAt(0, -0.15, 0);

      vinylGroup.rotation.y = -elapsed * 1.45;
      turntableGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.12 + smoothMouseX * 0.08;
      tonearmPivot.rotation.y = Math.sin(elapsed * 0.8) * 0.015;

      waveRings.forEach((ring, idx) => {
        const pulse = 1 + idx * 0.24 + Math.sin(elapsed * 1.8 + idx * 1.1) * 0.04;
        ring.scale.setScalar(pulse);
        ring.rotation.z = elapsed * (0.15 + idx * 0.05);
      });

      particles.rotation.y = elapsed * 0.04;

      renderer.render(scene, camera);
    };

    if (reducedMotion) {
      renderFrame();
    } else {
      const animate = () => {
        rafId = requestAnimationFrame(animate);
        if (!document.hidden && isVisible) {
          renderFrame();
        }
      };
      animate();
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObs.disconnect();
      intersectionObs.disconnect();

      grooveGeos.forEach((g) => g.dispose());
      grooveMats.forEach((m) => m.dispose());
      [coneGeo, baseGeo, rimGeo, platterGeo, vinylGeo, labelGeo, markerGeo, pivotBaseGeo, armGeo, headGeo, faderTrackGeo, cuePadGeo, waveGeo, particleGeo].forEach((g) => g.dispose());
      [coneMatCyan, coneMatViolet, baseMat, rimMat, platterMat, vinylMat, labelMat, markerMat, pivotBaseMat, headMat, particleMat].forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [qualityPreset, reducedMotion, mobileQualityMode]);

  if (!webglOk) {
    return (
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#080814] via-[#120d26] to-[#060a14]"
        aria-label="2D Fallback Turntable Visual"
      >
        <div className="relative flex h-64 w-64 items-center justify-center rounded-full border-2 border-violet-500/40 bg-slate-950/90 shadow-[0_0_80px_rgba(139,92,246,0.3)]">
          <div className="h-48 w-48 animate-spin rounded-full border border-cyan-400/40 bg-gradient-to-tr from-slate-900 to-slate-800 [animation-duration:8s]" />
          <div className="absolute h-16 w-16 rounded-full bg-gradient-to-br from-violet-500 to-cyan-400" />
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" aria-hidden="true" />;
};
