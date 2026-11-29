import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ActiveEffect, DetectedObject, Particle, WeaponType } from '../types';
import { soundEngine } from '../utils/soundEngine';

interface DestructionCanvasProps {
  imageUrl: string;
  objects: DetectedObject[];
  activeWeapon: WeaponType;
  showTargets: boolean;
  onObjectDestroyed: (obj: DetectedObject, weapon: WeaponType) => void;
  onRegisterExporter: (exporter: (() => Promise<string | null>) | null) => void;
  resetSignal: number;
}

interface ProjectedRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface CrackPolyline {
  points: { nx: number; ny: number }[];
  isCentral: boolean;
}

interface PostBurnState {
  id: string;
  box_2d: [number, number, number, number];
  burnStartTime: number;
  cracks: CrackPolyline[];
  lastWispTime: number;
  wispCount: number;
}

interface PostBurnWisp {
  burnId: string;
  x: number;
  y: number;
  vy: number;
  size: number;
  alpha: number;
  maxAlpha: number;
  age: number;
  maxAge: number;
  phase: number;
}

interface VaporShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  drawW: number;
  drawH: number;
  rotation: number;
  vRot: number;
  scale: number;
  alpha: number;
  age: number;
  delay: number;
  maxAge: number;
  swirlPhase: number;
  swirlAmp: number;
  dustEmitted: boolean;
}

function hash2D(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function projectBox(
  box: [number, number, number, number],
  width: number,
  height: number
): ProjectedRect {
  const [ymin, xmin, ymax, xmax] = box;
  return {
    left: (xmin / 1000) * width,
    top: (ymin / 1000) * height,
    width: ((xmax - xmin) / 1000) * width,
    height: ((ymax - ymin) / 1000) * height,
  };
}

export const DestructionCanvas: React.FC<DestructionCanvasProps> = ({
  imageUrl,
  objects,
  activeWeapon,
  showTargets,
  onObjectDestroyed,
  onRegisterExporter,
  resetSignal,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const damageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isShaking, setIsShaking] = useState(false);

  const particlesRef = useRef<Particle[]>([]);
  const effectsRef = useRef<ActiveEffect[]>([]);
  const postBurnsRef = useRef<PostBurnState[]>([]);
  const postBurnWispsRef = useRef<PostBurnWisp[]>([]);
  const vaporShardsRef = useRef<VaporShard[]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const objectsRef = useRef<DetectedObject[]>(objects);
  const showTargetsRef = useRef<boolean>(showTargets);
  const activeWeaponRef = useRef<WeaponType>(activeWeapon);

  objectsRef.current = objects;
  showTargetsRef.current = showTargets;
  activeWeaponRef.current = activeWeapon;

  const renderedSize = React.useMemo(() => {
    if (!stageSize.width || !stageSize.height || !naturalSize.width || !naturalSize.height) {
      return { width: 0, height: 0 };
    }
    const stageAspect = stageSize.width / stageSize.height;
    const imgAspect = naturalSize.width / naturalSize.height;
    if (imgAspect > stageAspect) {
      const w = Math.floor(stageSize.width);
      return { width: w, height: Math.floor(w / imgAspect) };
    }
    const h = Math.floor(stageSize.height);
    return { width: Math.floor(h * imgAspect), height: h };
  }, [stageSize, naturalSize]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ width: rect.width, height: rect.height });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });

      const base = document.createElement('canvas');
      base.width = img.naturalWidth;
      base.height = img.naturalHeight;
      const bctx = base.getContext('2d');
      if (bctx) {
        bctx.drawImage(img, 0, 0);
      }
      baseCanvasRef.current = base;

      const dmg = damageCanvasRef.current;
      if (dmg) {
        dmg.width = img.naturalWidth;
        dmg.height = img.naturalHeight;
        const dctx = dmg.getContext('2d');
        dctx?.clearRect(0, 0, dmg.width, dmg.height);
      }
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  useEffect(() => {
    const dmg = damageCanvasRef.current;
    if (dmg) {
      const dctx = dmg.getContext('2d');
      dctx?.clearRect(0, 0, dmg.width, dmg.height);
    }
    particlesRef.current = [];
    effectsRef.current = [];
    postBurnsRef.current = [];
    postBurnWispsRef.current = [];
    vaporShardsRef.current = [];
    pendingIdsRef.current.clear();
  }, [resetSignal]);

  useEffect(() => {
    const exporter = async (): Promise<string | null> => {
      const base = baseCanvasRef.current;
      const dmg = damageCanvasRef.current;
      if (!base) return null;

      const out = document.createElement('canvas');
      out.width = base.width;
      out.height = base.height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;

      ctx.drawImage(base, 0, 0);
      if (dmg) {
        ctx.drawImage(dmg, 0, 0, out.width, out.height);
      }
      return out.toDataURL('image/png');
    };

    onRegisterExporter(exporter);
    return () => onRegisterExporter(null);
  }, [onRegisterExporter, naturalSize]);

  const triggerShake = useCallback(() => {
    setIsShaking(false);
    requestAnimationFrame(() => {
      setIsShaking(true);
    });
    window.setTimeout(() => {
      setIsShaking(false);
    }, 450);
  }, []);

  const commitScorchCrater = useCallback((obj: DetectedObject) => {
    const dmg = damageCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!dmg || !base) return;
    const ctx = dmg.getContext('2d');
    const bctx = base.getContext('2d');
    if (!ctx || !bctx) return;

    const r = projectBox(obj.box_2d, dmg.width, dmg.height);
    const pad = Math.round(Math.max(20, Math.min(r.width, r.height) * 0.25));
    const sx = Math.max(0, Math.floor(r.left - pad));
    const sy = Math.max(0, Math.floor(r.top - pad));
    const sw = Math.min(base.width - sx, Math.ceil(r.width + pad * 2));
    const sh = Math.min(base.height - sy, Math.ceil(r.height + pad * 2));
    if (sw <= 2 || sh <= 2) return;

    const seed = obj.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);

    // 1. Copy base pixels & apply soft multiply soot bleed onto surrounding surface
    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = sw;
    patchCanvas.height = sh;
    const pctx = patchCanvas.getContext('2d');
    if (!pctx) return;

    pctx.drawImage(base, sx, sy, sw, sh, 0, 0, sw, sh);

    const localObjCx = r.left + r.width / 2 - sx;
    const localObjCy = r.top + r.height / 2 - sy;
    const halfW = Math.max(12, r.width * 0.5);
    const halfH = Math.max(12, r.height * 0.5);

    const sootCanvas = document.createElement('canvas');
    sootCanvas.width = sw;
    sootCanvas.height = sh;
    const sctx = sootCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, sw, sh);

      const sootRx = halfW * 1.38;
      const sootRy = halfH * 1.38;
      const sootMax = Math.max(sootRx, sootRy);
      sctx.save();
      sctx.translate(localObjCx, localObjCy);
      sctx.scale(sootRx / sootMax, sootRy / sootMax);
      const sg = sctx.createRadialGradient(0, 0, sootMax * 0.35, 0, 0, sootMax);
      sg.addColorStop(0, 'rgba(20, 18, 17, 0.92)');
      sg.addColorStop(0.58, 'rgba(38, 34, 32, 0.65)');
      sg.addColorStop(0.84, 'rgba(90, 82, 76, 0.28)');
      sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      sctx.fillStyle = sg;
      sctx.beginPath();
      sctx.arc(0, 0, sootMax, 0, Math.PI * 2);
      sctx.fill();

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + hash2D(i, 3, seed) * 0.4;
        const dist = sootMax * (0.55 + hash2D(i, 7, seed) * 0.28);
        const lr = sootMax * (0.16 + hash2D(i, 11, seed) * 0.14);
        const lx = Math.cos(a) * dist;
        const ly = Math.sin(a) * dist;
        const lg = sctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
        lg.addColorStop(0, 'rgba(28, 25, 23, 0.45)');
        lg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        sctx.fillStyle = lg;
        sctx.beginPath();
        sctx.arc(lx, ly, lr, 0, Math.PI * 2);
        sctx.fill();
      }
      sctx.restore();

      pctx.save();
      pctx.globalCompositeOperation = 'multiply';
      pctx.drawImage(sootCanvas, 0, 0);
      pctx.restore();
    }

    // 2. Edge-preserving Sobel char, heat-shrivel coordinate warp & blistering
    const origData = bctx.getImageData(sx, sy, sw, sh).data;
    const burnImg = pctx.getImageData(0, 0, sw, sh);
    const data = burnImg.data;
    const lumBuf = new Float32Array(sw * sh);
    for (let i = 0, p = 0; i < origData.length; i += 4, p++) {
      lumBuf[p] = 0.299 * origData[i] + 0.587 * origData[i + 1] + 0.114 * origData[i + 2];
    }

    const noiseScaleLow = Math.max(12, Math.min(halfW, halfH) * 0.28);
    const noiseScaleHigh = Math.max(4, noiseScaleLow * 0.32);
    const maxWarp = Math.min(6.5, Math.min(halfW, halfH) * 0.085);

    const lumAt = (px: number, py: number): number => {
      const cx = px < 0 ? 0 : px >= sw ? sw - 1 : px;
      const cy = py < 0 ? 0 : py >= sh ? sh - 1 : py;
      return lumBuf[cy * sw + cx];
    };

    for (let y = 0; y < sh; y++) {
      const ny = (y - localObjCy) / halfH;
      const absNy = Math.abs(ny);

      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const nx = (x - localObjCx) / halfW;
        const absNx = Math.abs(nx);

        const superDist = Math.pow(
          Math.pow(absNx, 2.4) + Math.pow(absNy, 2.4),
          1 / 2.4
        );

        const nLow = valueNoise2D(x / noiseScaleLow, y / noiseScaleLow, seed);
        const nHigh = valueNoise2D(x / noiseScaleHigh, y / noiseScaleHigh, seed + 19);
        const nFine = valueNoise2D(x / 3.0, y / 3.0, seed + 41);
        const fbm = nLow * 0.52 + nHigh * 0.32 + nFine * 0.16;

        const perturbedDist = superDist + (nLow - 0.5) * 0.26 + (nHigh - 0.5) * 0.12;

        // Outer feathered mask for irregular soot bleed onto real surface
        const outerEdge = Math.max(
          Math.abs((x - localObjCx) / (halfW + pad * 0.92)),
          Math.abs((y - localObjCy) / (halfH + pad * 0.92))
        );
        const bleedDist = superDist + (nLow - 0.5) * 0.18;
        let alphaFactor = 1;
        if (bleedDist > 1.02) {
          const fadeT = Math.min(1, (bleedDist - 1.02) / 0.48);
          alphaFactor = Math.max(0, 1 - fadeT * fadeT);
        }
        if (outerEdge > 0.85) {
          alphaFactor *= Math.max(0, 1 - (outerEdge - 0.85) / 0.15);
        }

        if (perturbedDist < 1.08) {
          // Slight heat-shrivel / melt displacement
          const warpIntensity = Math.max(0, 1 - perturbedDist / 1.08) * maxWarp;
          const wx = Math.max(
            0,
            Math.min(
              sw - 1,
              Math.round(x + (Math.sin(y * 0.16 + nHigh * 6.2 + seed) * 0.65 + (nLow - 0.5)) * warpIntensity)
            )
          );
          const wy = Math.max(
            0,
            Math.min(
              sh - 1,
              Math.round(y + (Math.cos(x * 0.16 + nHigh * 6.2 + seed) * 0.65 + (nFine - 0.5)) * warpIntensity)
            )
          );

          const wIdx = (wy * sw + wx) * 4;
          const origLum = lumBuf[wy * sw + wx];

          // 3x3 Sobel high-pass structural edge check
          const gx =
            -lumAt(wx - 1, wy - 1) +
            lumAt(wx + 1, wy - 1) -
            2 * lumAt(wx - 1, wy) +
            2 * lumAt(wx + 1, wy) -
            lumAt(wx - 1, wy + 1) +
            lumAt(wx + 1, wy + 1);
          const gy =
            -lumAt(wx - 1, wy - 1) -
            2 * lumAt(wx, wy - 1) -
            lumAt(wx + 1, wy - 1) +
            lumAt(wx - 1, wy + 1) +
            2 * lumAt(wx, wy + 1) +
            lumAt(wx + 1, wy + 1);
          const sobelMag = Math.min(255, Math.hypot(gx, gy) * 0.34);
          const edgeStrength = Math.min(1, Math.max(0, (sobelMag - 14) / 70));

          // Subtle blistering texture modulation
          const blister = nFine > 0.72 ? (nFine - 0.72) * 32 : 0;
          const charLum = origLum * 0.22 + blister;

          let charR: number;
          let charG: number;
          let charB: number;

          if (edgeStrength > 0.38 || fbm < 0.36) {
            // Crisp high-contrast black carbonized ridges (#09090B)
            const ridgeDarken = 1 - Math.min(0.85, edgeStrength * 0.9);
            const tone = Math.min(22, charLum * 0.22) * ridgeDarken;
            charR = 9 + tone;
            charG = 9 + tone * 0.92;
            charB = 11 + tone * 0.88;
          } else if (fbm < 0.66) {
            // Deep charcoal-ash (#292524)
            const t = (fbm - 0.36) / 0.3;
            const ashLift = charLum * 0.48;
            charR = 32 + t * 14 + ashLift;
            charG = 28 + t * 13 + ashLift * 0.94;
            charB = 27 + t * 12 + ashLift * 0.9;
          } else {
            // Flaky grey-brown ash (#44403C)
            const ashLift = charLum * 0.68;
            charR = 58 + ashLift;
            charG = 53 + ashLift * 0.95;
            charB = 49 + ashLift * 0.9;
          }

          // Blend structural edges sharply toward carbonized #09090B
          if (edgeStrength > 0.15) {
            const ridgeMix = Math.min(0.82, edgeStrength * 0.85);
            charR = charR * (1 - ridgeMix) + 9 * ridgeMix;
            charG = charG * (1 - ridgeMix) + 9 * ridgeMix;
            charB = charB * (1 - ridgeMix) + 11 * ridgeMix;
          }

          // Singed amber-brown scorched edges (#7C2D12 -> #9A3412) around outer rim
          if (perturbedDist > 0.68 && perturbedDist < 1.06) {
            const singeArc = Math.sin(((perturbedDist - 0.68) / 0.38) * Math.PI);
            const singeW = Math.max(0, singeArc * (0.48 + nHigh * 0.32));
            const rimR = nHigh > 0.5 ? 154 : 124; // #9A3412 or #7C2D12
            const rimG = nHigh > 0.5 ? 52 : 45;
            const rimB = 18;
            charR = charR * (1 - singeW) + rimR * singeW;
            charG = charG * (1 - singeW) + rimG * singeW;
            charB = charB * (1 - singeW) + rimB * singeW;
          }

          const burnMix =
            perturbedDist <= 0.74
              ? 0.97
              : Math.max(0, Math.min(0.97, 1 - (perturbedDist - 0.74) / 0.34));

          const baseSootR = data[wIdx] * 0.35 + data[idx] * 0.65;
          const baseSootG = data[wIdx + 1] * 0.35 + data[idx + 1] * 0.65;
          const baseSootB = data[wIdx + 2] * 0.35 + data[idx + 2] * 0.65;

          data[idx] = Math.round(baseSootR * (1 - burnMix) + charR * burnMix);
          data[idx + 1] = Math.round(baseSootG * (1 - burnMix) + charG * burnMix);
          data[idx + 2] = Math.round(baseSootB * (1 - burnMix) + charB * burnMix);
        }

        data[idx + 3] = Math.round(data[idx + 3] * alphaFactor);
      }
    }

    pctx.putImageData(burnImg, 0, 0);

    // 3. Irregular, branching alligator-skin char fracture lines
    const cracks: CrackPolyline[] = [];
    const primaryCount = 9;
    const toLocalPx = (pt: { nx: number; ny: number }) => ({
      x: localObjCx + pt.nx * halfW,
      y: localObjCy + pt.ny * halfH,
    });

    for (let i = 0; i < primaryCount; i++) {
      const baseAngle = (i / primaryCount) * Math.PI * 2 + (hash2D(i, 2, seed) - 0.5) * 0.42;
      const steps = 4;
      const pts: { nx: number; ny: number }[] = [];
      let curR = 0.05 + hash2D(i, 5, seed) * 0.08;
      let curA = baseAngle;
      pts.push({ nx: Math.cos(curA) * curR, ny: Math.sin(curA) * curR });

      for (let s = 1; s <= steps; s++) {
        curR += 0.16 + hash2D(i * 10 + s, 9, seed) * 0.09;
        curA += (hash2D(i * 10 + s, 13, seed) - 0.5) * 0.58;
        pts.push({
          nx: Math.cos(curA) * Math.min(0.92, curR),
          ny: Math.sin(curA) * Math.min(0.92, curR),
        });
      }
      cracks.push({ points: pts, isCentral: true });

      // Branching alligator-scale sub-cracks
      if (pts.length >= 3) {
        const forkOrigin = pts[1];
        const forkA = baseAngle + (i % 2 === 0 ? 0.72 : -0.72);
        const forkMid = {
          nx: forkOrigin.nx + Math.cos(forkA) * 0.22,
          ny: forkOrigin.ny + Math.sin(forkA) * 0.22,
        };
        const forkEnd = {
          nx: forkMid.nx + Math.cos(forkA + (hash2D(i, 21, seed) - 0.5) * 0.7) * 0.24,
          ny: forkMid.ny + Math.sin(forkA + (hash2D(i, 21, seed) - 0.5) * 0.7) * 0.24,
        };
        cracks.push({ points: [forkOrigin, forkMid, forkEnd], isCentral: i % 2 === 0 });
      }
    }

    // Cross-links forming polygonal alligator-skin char plates
    for (let i = 0; i < primaryCount; i++) {
      const nextIdx = (i + 1) % primaryCount;
      const pA = cracks[i * 2]?.points[2] ?? cracks[0].points[1];
      const pB = cracks[nextIdx * 2]?.points[2] ?? cracks[0].points[1];
      if (pA && pB) {
        const mid = {
          nx: (pA.nx + pB.nx) * 0.5 + (hash2D(i, 31, seed) - 0.5) * 0.12,
          ny: (pA.ny + pB.ny) * 0.5 + (hash2D(i, 33, seed) - 0.5) * 0.12,
        };
        cracks.push({ points: [pA, mid, pB], isCentral: false });
      }
    }

    pctx.save();
    pctx.lineCap = 'round';
    pctx.lineJoin = 'round';
    for (const crack of cracks) {
      const localPts = crack.points.map(toLocalPx);
      if (localPts.length < 2) continue;

      // Subtle flaky ash edge highlight next to fissure
      pctx.beginPath();
      pctx.moveTo(localPts[0].x + 1.1, localPts[0].y + 1.1);
      for (let k = 1; k < localPts.length; k++) {
        pctx.lineTo(localPts[k].x + 1.1, localPts[k].y + 1.1);
      }
      pctx.strokeStyle = 'rgba(68, 64, 60, 0.55)';
      pctx.lineWidth = Math.max(1.2, Math.min(halfW, halfH) * 0.022);
      pctx.stroke();

      // Deep pitch-black alligator char trench
      pctx.beginPath();
      pctx.moveTo(localPts[0].x, localPts[0].y);
      for (let k = 1; k < localPts.length; k++) {
        pctx.lineTo(localPts[k].x, localPts[k].y);
      }
      pctx.strokeStyle = 'rgba(9, 9, 11, 0.94)';
      pctx.lineWidth = crack.isCentral
        ? Math.max(2.0, Math.min(halfW, halfH) * 0.036)
        : Math.max(1.2, Math.min(halfW, halfH) * 0.022);
      pctx.stroke();
    }
    pctx.restore();

    ctx.drawImage(patchCanvas, sx, sy);

    // Register central cracks for 5-second cooling ember glow & continuous smoke wisps
    const [ymin, xmin, ymax, xmax] = obj.box_2d;
    const boxMidX = (xmin + xmax) / 2;
    const boxMidY = (ymin + ymax) / 2;
    const boxHalfW = (xmax - xmin) / 2;
    const boxHalfH = (ymax - ymin) / 2;

    const normCracks: CrackPolyline[] = cracks
      .filter((c) => c.isCentral)
      .map((c) => ({
        isCentral: true,
        points: c.points.slice(0, 3).map((pt) => ({
          nx: boxMidX + pt.nx * boxHalfW,
          ny: boxMidY + pt.ny * boxHalfH,
        })),
      }));

    postBurnsRef.current.push({
      id: obj.id,
      box_2d: obj.box_2d,
      burnStartTime: performance.now(),
      cracks: normCracks,
      lastWispTime: performance.now() + 280,
      wispCount: 0,
    });
  }, []);

  const commitVaporizePatch = useCallback((obj: DetectedObject) => {
    const dmg = damageCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!dmg || !base) return;
    const ctx = dmg.getContext('2d');
    const bctx = base.getContext('2d');
    if (!ctx || !bctx) return;

    const r = projectBox(obj.box_2d, dmg.width, dmg.height);
    const border = 12;
    const sx = Math.max(0, Math.floor(r.left) - border);
    const sy = Math.max(0, Math.floor(r.top) - border);
    const ex = Math.min(base.width, Math.ceil(r.left + r.width) + border);
    const ey = Math.min(base.height, Math.ceil(r.top + r.height) + border);
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw <= 4 || sh <= 4) return;

    const bx0 = Math.max(0, Math.floor(r.left) - sx);
    const by0 = Math.max(0, Math.floor(r.top) - sy);
    const bx1 = Math.min(sw, Math.ceil(r.left + r.width) - sx);
    const by1 = Math.min(sh, Math.ceil(r.top + r.height) - sy);
    const bw = Math.max(1, bx1 - bx0);
    const bh = Math.max(1, by1 - by0);

    const srcImg = bctx.getImageData(sx, sy, sw, sh);
    const src = srcImg.data;

    const patch = document.createElement('canvas');
    patch.width = sw;
    patch.height = sh;
    const pctx = patch.getContext('2d');
    if (!pctx) return;

    const outImg = pctx.createImageData(sw, sh);
    const out = outImg.data;
    const feather = Math.max(3, Math.min(8, Math.round(Math.min(bw, bh) * 0.08)));

    const hasTop = by0 > 0;
    const hasBot = by1 < sh;
    const hasLeft = bx0 > 0;
    const hasRight = bx1 < sw;

    // Precompute strip-averaged RGB for each column (top/bottom) and row (left/right)
    const topMean = new Float32Array(sw * 3);
    const botMean = new Float32Array(sw * 3);
    const leftMean = new Float32Array(sh * 3);
    const rightMean = new Float32Array(sh * 3);

    if (hasTop) {
      for (let x = 0; x < sw; x++) {
        let sr = 0, sg = 0, sb = 0;
        for (let y = 0; y < by0; y++) {
          const i = (y * sw + x) * 4;
          sr += src[i];
          sg += src[i + 1];
          sb += src[i + 2];
        }
        topMean[x * 3] = sr / by0;
        topMean[x * 3 + 1] = sg / by0;
        topMean[x * 3 + 2] = sb / by0;
      }
    }

    if (hasBot) {
      const cnt = sh - by1;
      for (let x = 0; x < sw; x++) {
        let sr = 0, sg = 0, sb = 0;
        for (let y = by1; y < sh; y++) {
          const i = (y * sw + x) * 4;
          sr += src[i];
          sg += src[i + 1];
          sb += src[i + 2];
        }
        botMean[x * 3] = sr / cnt;
        botMean[x * 3 + 1] = sg / cnt;
        botMean[x * 3 + 2] = sb / cnt;
      }
    }

    if (hasLeft) {
      for (let y = 0; y < sh; y++) {
        let sr = 0, sg = 0, sb = 0;
        for (let x = 0; x < bx0; x++) {
          const i = (y * sw + x) * 4;
          sr += src[i];
          sg += src[i + 1];
          sb += src[i + 2];
        }
        leftMean[y * 3] = sr / bx0;
        leftMean[y * 3 + 1] = sg / bx0;
        leftMean[y * 3 + 2] = sb / bx0;
      }
    }

    if (hasRight) {
      const cnt = sw - bx1;
      for (let y = 0; y < sh; y++) {
        let sr = 0, sg = 0, sb = 0;
        for (let x = bx1; x < sw; x++) {
          const i = (y * sw + x) * 4;
          sr += src[i];
          sg += src[i + 1];
          sb += src[i + 2];
        }
        rightMean[y * 3] = sr / cnt;
        rightMean[y * 3 + 1] = sg / cnt;
        rightMean[y * 3 + 2] = sb / cnt;
      }
    }

    const mirrorIdx = (offset: number, span: number) => {
      if (span <= 1) return 0;
      const period = span * 2;
      const m = ((offset % period) + period) % period;
      return m < span ? m : period - 1 - m;
    };

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const dxIn = Math.min(x - bx0, bx1 - 1 - x);
        const dyIn = Math.min(y - by0, by1 - 1 - y);
        const minEdgeDist = Math.min(dxIn, dyIn);

        if (minEdgeDist < -feather) {
          out[idx + 3] = 0;
          continue;
        }

        const cx = Math.max(bx0, Math.min(bx1 - 1, x));
        const cy = Math.max(by0, Math.min(by1 - 1, y));

        const dTop = cy - by0 + 1;
        const dBot = by1 - cy;
        const dLeft = cx - bx0 + 1;
        const dRight = bx1 - cx;

        let wSum = 0;
        let rAcc = 0, gAcc = 0, bAcc = 0;
        let grainR = 0, grainG = 0, grainB = 0;

        if (hasTop) {
          const w = 1 / (dTop * dTop);
          wSum += w;
          rAcc += topMean[cx * 3] * w;
          gAcc += topMean[cx * 3 + 1] * w;
          bAcc += topMean[cx * 3 + 2] * w;

          const ty = by0 - 1 - mirrorIdx(cy - by0, by0);
          const ti = (ty * sw + cx) * 4;
          grainR += (src[ti] - topMean[cx * 3]) * w;
          grainG += (src[ti + 1] - topMean[cx * 3 + 1]) * w;
          grainB += (src[ti + 2] - topMean[cx * 3 + 2]) * w;
        }

        if (hasBot) {
          const w = 1 / (dBot * dBot);
          wSum += w;
          rAcc += botMean[cx * 3] * w;
          gAcc += botMean[cx * 3 + 1] * w;
          bAcc += botMean[cx * 3 + 2] * w;

          const by = by1 + mirrorIdx(by1 - 1 - cy, sh - by1);
          const bi = (by * sw + cx) * 4;
          grainR += (src[bi] - botMean[cx * 3]) * w;
          grainG += (src[bi + 1] - botMean[cx * 3 + 1]) * w;
          grainB += (src[bi + 2] - botMean[cx * 3 + 2]) * w;
        }

        if (hasLeft) {
          const w = 1 / (dLeft * dLeft);
          wSum += w;
          rAcc += leftMean[cy * 3] * w;
          gAcc += leftMean[cy * 3 + 1] * w;
          bAcc += leftMean[cy * 3 + 2] * w;

          const lx = bx0 - 1 - mirrorIdx(cx - bx0, bx0);
          const li = (cy * sw + lx) * 4;
          grainR += (src[li] - leftMean[cy * 3]) * w;
          grainG += (src[li + 1] - leftMean[cy * 3 + 1]) * w;
          grainB += (src[li + 2] - leftMean[cy * 3 + 2]) * w;
        }

        if (hasRight) {
          const w = 1 / (dRight * dRight);
          wSum += w;
          rAcc += rightMean[cy * 3] * w;
          gAcc += rightMean[cy * 3 + 1] * w;
          bAcc += rightMean[cy * 3 + 2] * w;

          const rx = bx1 + mirrorIdx(bx1 - 1 - cx, sw - bx1);
          const ri = (cy * sw + rx) * 4;
          grainR += (src[ri] - rightMean[cy * 3]) * w;
          grainG += (src[ri + 1] - rightMean[cy * 3 + 1]) * w;
          grainB += (src[ri + 2] - rightMean[cy * 3 + 2]) * w;
        }

        if (wSum <= 0) {
          out[idx + 3] = 0;
          continue;
        }

        const pr = Math.max(0, Math.min(255, Math.round((rAcc + grainR * 0.85) / wSum)));
        const pg = Math.max(0, Math.min(255, Math.round((gAcc + grainG * 0.85) / wSum)));
        const pb = Math.max(0, Math.min(255, Math.round((bAcc + grainB * 0.85) / wSum)));

        let alpha = 255;
        if (minEdgeDist < feather) {
          const t = (minEdgeDist + feather) / (feather * 2);
          const smooth = Math.max(0, Math.min(1, t));
          alpha = Math.round(smooth * smooth * (3 - 2 * smooth) * 255);
        }

        out[idx] = pr;
        out[idx + 1] = pg;
        out[idx + 2] = pb;
        out[idx + 3] = alpha;
      }
    }

    pctx.putImageData(outImg, 0, 0);
    ctx.drawImage(patch, sx, sy);
  }, []);

  const commitLaserSlice = useCallback((obj: DetectedObject) => {
    const dmg = damageCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!dmg || !base) return;
    const ctx = dmg.getContext('2d');
    if (!ctx) return;

    const r = projectBox(obj.box_2d, dmg.width, dmg.height);
    const x1 = r.left - r.width * 0.08;
    const y1 = r.top - r.height * 0.08;
    const x2 = r.left + r.width * 1.08;
    const y2 = r.top + r.height * 1.08;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const shift = Math.max(5, Math.min(12, Math.min(r.width, r.height) * 0.04));

    ctx.save();
    ctx.fillStyle = 'rgba(9, 9, 11, 0.24)';
    ctx.beginPath();
    ctx.roundRect(r.left, r.top, r.width, r.height, 8);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 + 2000, y2 - 2000);
    ctx.lineTo(x1 + 2000, y1 - 2000);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      base,
      r.left,
      r.top,
      r.width,
      r.height,
      r.left + nx * shift,
      r.top + ny * shift,
      r.width,
      r.height
    );
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 - 2000, y2 + 2000);
    ctx.lineTo(x1 - 2000, y1 + 2000);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      base,
      r.left,
      r.top,
      r.width,
      r.height,
      r.left - nx * shift,
      r.top - ny * shift,
      r.width,
      r.height
    );
    ctx.restore();

    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0, 102, 255, 0.55)';
    ctx.lineWidth = Math.max(10, shift * 2.1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = Math.max(5, shift * 1.15);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#FF4500';
    ctx.lineWidth = Math.max(2.5, shift * 0.55);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.restore();
  }, []);

  const spawnExplosionParticles = useCallback((rect: ProjectedRect) => {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const baseScale = Math.max(36, Math.min(130, Math.max(rect.width, rect.height) * 0.52));
    const out: Particle[] = [];

    // 42 volumetric multi-stage fireball plumes
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const distFactor = Math.random();
      const spd = (0.8 + distFactor * 4.6) * (baseScale / 70);
      const maxLife = 28 + Math.random() * 26;
      out.push({
        x: cx + (Math.random() - 0.5) * rect.width * 0.36,
        y: cy + (Math.random() - 0.5) * rect.height * 0.36,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.1,
        size: baseScale * (0.34 + Math.random() * 0.42),
        grow: 1.3 + Math.random() * 1.4,
        color: '#FFFFFF',
        alpha: 0.95,
        decay: 1 / maxLife,
        gravity: -0.06,
        drag: 0.93,
        life: 0,
        maxLife,
        kind: 'fire_plume',
      });
    }

    // 88 high-velocity glowing spark streaks with velocity trails
    for (let i = 0; i < 88; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 13;
      const px = cx + (Math.random() - 0.5) * rect.width * 0.2;
      const py = cy + (Math.random() - 0.5) * rect.height * 0.2;
      const toneRoll = Math.random();
      out.push({
        x: px,
        y: py,
        prevX: px,
        prevY: py,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 2.6,
        size: 1.4 + Math.random() * 2.2,
        color: toneRoll > 0.65 ? '#FFFBEB' : toneRoll > 0.3 ? '#FDE047' : '#F97316',
        alpha: 1,
        decay: 0.018 + Math.random() * 0.022,
        gravity: 0.26,
        drag: 0.96,
        kind: 'ember',
      });
    }

    // 26 rolling dark volumetric smoke clouds
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 2.4;
      const maxLife = 62 + Math.random() * 38;
      out.push({
        x: cx + (Math.random() - 0.5) * rect.width * 0.45,
        y: cy + (Math.random() - 0.5) * rect.height * 0.45,
        vx: Math.cos(a) * spd,
        vy: -0.8 - Math.random() * 1.9,
        size: baseScale * (0.45 + Math.random() * 0.5),
        grow: 0.75 + Math.random() * 0.85,
        color: '#18181B',
        alpha: 0.72,
        decay: 1 / maxLife,
        gravity: -0.025,
        drag: 0.97,
        life: 0,
        maxLife,
        kind: 'smoke',
      });
    }

    particlesRef.current.push(...out);
  }, []);

  const spawnVaporizePixels = useCallback(
    (obj: DetectedObject, rect: ProjectedRect) => {
      const base = baseCanvasRef.current;
      if (!base) return;
      const natRect = projectBox(obj.box_2d, base.width, base.height);

      // Slice exact cropped object region into 6x6px textured photo shards
      const shardCssSize = 6;
      const rawCols = Math.max(3, Math.round(rect.width / shardCssSize));
      const rawRows = Math.max(3, Math.round(rect.height / shardCssSize));
      const maxShards = 1100;
      const stride = Math.max(1, Math.ceil(Math.sqrt((rawCols * rawRows) / maxShards)));
      const cols = Math.max(3, Math.floor(rawCols / stride));
      const rows = Math.max(3, Math.floor(rawRows / stride));

      const drawW = rect.width / cols;
      const drawH = rect.height / rows;
      const natTileW = Math.max(1, natRect.width / cols);
      const natTileH = Math.max(1, natRect.height / rows);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const newShards: VaporShard[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = rect.left + (c + 0.5) * drawW;
          const py = rect.top + (r + 0.5) * drawH;
          const dx = px - cx;
          const dy = py - cy;
          const distNorm = Math.min(1, Math.hypot(dx / (rect.width * 0.5 + 1), dy / (rect.height * 0.5 + 1)));

          newShards.push({
            x: px,
            y: py,
            vx: (dx / (rect.width + 1)) * 2.2 + (Math.random() - 0.5) * 1.4,
            vy: -1.1 - Math.random() * 2.4 - (1 - r / rows) * 0.8,
            sx: Math.max(0, Math.min(base.width - 1, natRect.left + c * natTileW)),
            sy: Math.max(0, Math.min(base.height - 1, natRect.top + r * natTileH)),
            sw: natTileW,
            sh: natTileH,
            drawW: Math.max(shardCssSize, drawW + 0.5),
            drawH: Math.max(shardCssSize, drawH + 0.5),
            rotation: 0,
            vRot: (Math.random() - 0.5) * 0.16,
            scale: 1,
            alpha: 1,
            age: 0,
            delay: Math.round((1 - distNorm) * 4 + Math.random() * 7),
            maxAge: 28 + Math.round(Math.random() * 18),
            swirlPhase: Math.random() * Math.PI * 2,
            swirlAmp: (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.65),
            dustEmitted: false,
          });
        }
      }
      vaporShardsRef.current.push(...newShards);

      // Initial glowing cyan & white micro-dust burst
      const dust: Particle[] = [];
      for (let i = 0; i < 48; i++) {
        const px = rect.left + Math.random() * rect.width;
        const py = rect.top + Math.random() * rect.height;
        const isCyan = i % 3 !== 0;
        dust.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 2.4,
          vy: -1.2 - Math.random() * 2.8,
          size: 1.5 + Math.random() * 2.2,
          color: isCyan ? '#22D3EE' : '#FAF8F4',
          alpha: 0.95,
          decay: 0.02 + Math.random() * 0.018,
          gravity: -0.035,
          drag: 0.97,
          kind: 'spark',
        });
      }
      particlesRef.current.push(...dust);
    },
    []
  );

  const spawnLaserParticles = useCallback((rect: ProjectedRect) => {
    const out: Particle[] = [];
    for (let i = 0; i < 24; i++) {
      const t = Math.random();
      const px = rect.left + t * rect.width;
      const py = rect.top + t * rect.height;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      out.push({
        x: px,
        y: py,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.2,
        size: 2 + Math.random() * 3,
        color: i % 2 === 0 ? '#0066FF' : '#E0F2FE',
        alpha: 1,
        decay: 0.025 + Math.random() * 0.02,
        gravity: 0.12,
        drag: 0.95,
        kind: 'spark',
      });
    }

    for (let i = 0; i < 14; i++) {
      const t = 0.15 + Math.random() * 0.7;
      out.push({
        x: rect.left + t * rect.width + (Math.random() - 0.5) * 14,
        y: rect.top + t * rect.height + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -0.9 - Math.random() * 1.4,
        size: 10 + Math.random() * 14,
        color: '#1C1917',
        alpha: 0.55,
        decay: 0.008 + Math.random() * 0.006,
        gravity: -0.015,
        drag: 0.99,
        kind: 'laser_wisp',
      });
    }

    particlesRef.current.push(...out);
  }, []);

  const triggerWeaponOnObject = useCallback(
    (obj: DetectedObject, tapX: number, tapY: number) => {
      if (obj.destroyed || pendingIdsRef.current.has(obj.id)) return;

      const weapon = activeWeaponRef.current;
      const rect = projectBox(obj.box_2d, renderedSize.width, renderedSize.height);
      const now = performance.now();

      if (weapon === 'SCORCH') {
        pendingIdsRef.current.add(obj.id);
        soundEngine.playScorchFuse();
        effectsRef.current.push({
          id: obj.id,
          weapon: 'SCORCH',
          startTime: now,
          duration: 900,
          tapX,
          tapY,
          rect,
          damageCommitted: false,
        });
      } else if (weapon === 'VAPORIZE') {
        soundEngine.playVaporize();
        commitVaporizePatch(obj);
        spawnVaporizePixels(obj, rect);
        effectsRef.current.push({
          id: obj.id,
          weapon: 'VAPORIZE',
          startTime: now,
          duration: 520,
          tapX,
          tapY,
          rect,
          damageCommitted: true,
        });
        onObjectDestroyed(obj, 'VAPORIZE');
      } else if (weapon === 'LASER') {
        soundEngine.playLaserSlice();
        commitLaserSlice(obj);
        spawnLaserParticles(rect);
        effectsRef.current.push({
          id: obj.id,
          weapon: 'LASER',
          startTime: now,
          duration: 580,
          tapX,
          tapY,
          rect,
          damageCommitted: true,
        });
        onObjectDestroyed(obj, 'LASER');
      }
    },
    [
      renderedSize.width,
      renderedSize.height,
      commitVaporizePatch,
      spawnVaporizePixels,
      commitLaserSlice,
      spawnLaserParticles,
      onObjectDestroyed,
    ]
  );

  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas || !renderedSize.width || !renderedSize.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(renderedSize.width * dpr);
    canvas.height = Math.round(renderedSize.height * dpr);

    let rafId = 0;

    const renderFrame = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, renderedSize.width, renderedSize.height);

      const objs = objectsRef.current;
      const showAll = showTargetsRef.current;
      const hoveredId = hoveredIdRef.current;

      for (const obj of objs) {
        if (obj.destroyed || pendingIdsRef.current.has(obj.id)) continue;
        const isHovered = hoveredId === obj.id;
        if (!showAll && !isHovered) continue;

        const r = projectBox(obj.box_2d, renderedSize.width, renderedSize.height);
        const corner = Math.max(10, Math.min(20, Math.min(r.width, r.height) * 0.22));
        const strokeColor = isHovered ? '#FF4500' : '#FAF8F4';

        ctx.save();
        ctx.shadowColor = 'rgba(9, 9, 11, 0.85)';
        ctx.shadowBlur = 4;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isHovered ? 2.5 : 1.75;
        ctx.globalAlpha = isHovered ? 0.98 : 0.82;

        if (isHovered) {
          ctx.fillStyle = 'rgba(255, 69, 0, 0.12)';
          ctx.fillRect(r.left, r.top, r.width, r.height);
        }

        // Top-left
        ctx.beginPath();
        ctx.moveTo(r.left, r.top + corner);
        ctx.lineTo(r.left, r.top);
        ctx.lineTo(r.left + corner, r.top);
        // Top-right
        ctx.moveTo(r.left + r.width - corner, r.top);
        ctx.lineTo(r.left + r.width, r.top);
        ctx.lineTo(r.left + r.width, r.top + corner);
        // Bottom-right
        ctx.moveTo(r.left + r.width, r.top + r.height - corner);
        ctx.lineTo(r.left + r.width, r.top + r.height);
        ctx.lineTo(r.left + r.width - corner, r.top + r.height);
        // Bottom-left
        ctx.moveTo(r.left + corner, r.top + r.height);
        ctx.lineTo(r.left, r.top + r.height);
        ctx.lineTo(r.left, r.top + r.height - corner);
        ctx.stroke();

        const labelText = obj.label;
        ctx.font = '700 10px Montserrat, sans-serif';
        const metrics = ctx.measureText(labelText);
        const padX = 7;
        const tagW = metrics.width + padX * 2;
        const tagH = 18;
        const tagX = Math.max(4, Math.min(renderedSize.width - tagW - 4, r.left));
        const tagY = r.top > 24 ? r.top - tagH - 4 : r.top + 4;

        ctx.shadowBlur = 0;
        ctx.globalAlpha = isHovered ? 0.98 : 0.9;
        ctx.fillStyle = isHovered ? '#FF4500' : '#09090B';
        ctx.beginPath();
        ctx.roundRect(tagX, tagY, tagW, tagH, 4);
        ctx.fill();
        ctx.strokeStyle = isHovered ? '#FAF8F4' : '#27272A';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#FAF8F4';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, tagX + padX, tagY + tagH / 2 + 0.5);
        ctx.restore();
      }

      // Post-burn cooling embers (5s cooldown) & continuous wispy smoke
      for (const burn of postBurnsRef.current) {
        const burnElapsed = now - burn.burnStartTime;
        if (burnElapsed < 5000) {
          const coolFactor = Math.max(0, 1 - burnElapsed / 5000);
          const pulse = 0.72 + 0.28 * Math.sin(now * 0.0085 + burn.burnStartTime * 0.01);
          const emberAlpha = coolFactor * pulse;

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          for (const crack of burn.cracks) {
            if (crack.points.length < 2) continue;
            ctx.beginPath();
            ctx.moveTo(
              (crack.points[0].nx / 1000) * renderedSize.width,
              (crack.points[0].ny / 1000) * renderedSize.height
            );
            for (let k = 1; k < crack.points.length; k++) {
              ctx.lineTo(
                (crack.points[k].nx / 1000) * renderedSize.width,
                (crack.points[k].ny / 1000) * renderedSize.height
              );
            }
            ctx.strokeStyle = `rgba(153, 27, 27, ${emberAlpha * 0.85})`;
            ctx.lineWidth = 4.2;
            ctx.stroke();

            ctx.strokeStyle = `rgba(234, 88, 12, ${emberAlpha * 0.9})`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          ctx.restore();
        }

        const activeWispsForBurn = postBurnWispsRef.current.filter(
          (w) => w.burnId === burn.id
        ).length;
        if (activeWispsForBurn < 3 && now - burn.lastWispTime >= 620) {
          burn.lastWispTime = now;
          const r = projectBox(burn.box_2d, renderedSize.width, renderedSize.height);
          const ox = r.left + r.width * (0.35 + Math.random() * 0.3);
          const oy = r.top + r.height * (0.38 + Math.random() * 0.24);
          postBurnWispsRef.current.push({
            burnId: burn.id,
            x: ox,
            y: oy,
            vy: -0.45 - Math.random() * 0.25,
            size: Math.max(10, Math.min(22, Math.min(r.width, r.height) * 0.16)),
            alpha: 0,
            maxAlpha: 0.24 + Math.random() * 0.08,
            age: 0,
            maxAge: 140 + Math.random() * 50,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      const aliveWisps: PostBurnWisp[] = [];
      for (const w of postBurnWispsRef.current) {
        w.age += 1;
        if (w.age >= w.maxAge) continue;
        const p = w.age / w.maxAge;
        w.y += w.vy;
        w.x += Math.sin(w.age * 0.045 + w.phase) * 0.38;
        w.size += 0.14;
        w.alpha = p < 0.2 ? (p / 0.2) * w.maxAlpha : (1 - (p - 0.2) / 0.8) * w.maxAlpha;

        ctx.save();
        const rad = w.size / 2;
        const wg = ctx.createRadialGradient(w.x, w.y, rad * 0.1, w.x, w.y, rad);
        wg.addColorStop(0, `rgba(161, 161, 170, ${w.alpha})`);
        wg.addColorStop(0.55, `rgba(113, 113, 122, ${w.alpha * 0.55})`);
        wg.addColorStop(1, 'rgba(82, 82, 91, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        aliveWisps.push(w);
      }
      postBurnWispsRef.current = aliveWisps;

      const nextEffects: ActiveEffect[] = [];
      for (const fx of effectsRef.current) {
        const elapsed = now - fx.startTime;
        if (elapsed >= fx.duration) {
          continue;
        }

        if (fx.weapon === 'SCORCH') {
          if (elapsed < 220) {
            const p = elapsed / 220;
            const pulse = 10 + Math.sin(p * Math.PI * 6) * 5 + p * 8;
            ctx.save();
            ctx.strokeStyle = '#FF4500';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(fx.tapX, fx.tapY, pulse, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#FFFBEB';
            ctx.beginPath();
            ctx.arc(fx.tapX, fx.tapY, 4, 0, Math.PI * 2);
            ctx.fill();

            for (let s = 0; s < 4; s++) {
              const a = now * 0.025 + (s * Math.PI) / 2;
              const sx = fx.tapX + Math.cos(a) * (pulse + 4);
              const sy = fx.tapY + Math.sin(a) * (pulse + 4);
              ctx.fillStyle = '#FACC15';
              ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
            }
            ctx.restore();
          } else {
            if (!fx.damageCommitted) {
              fx.damageCommitted = true;
              const target = objs.find((o) => o.id === fx.id);
              if (target) {
                pendingIdsRef.current.delete(target.id);
                commitScorchCrater(target);
                spawnExplosionParticles(fx.rect);
                triggerShake();
                soundEngine.playScorchExplosion();
                onObjectDestroyed(target, 'SCORCH');
              }
            }

            const expP = (elapsed - 220) / (fx.duration - 220);
            const cx = fx.rect.left + fx.rect.width / 2;
            const cy = fx.rect.top + fx.rect.height / 2;
            const maxRing = Math.max(fx.rect.width, fx.rect.height) * 1.18;

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            // Initial blinding white-yellow core flash
            if (expP < 0.28) {
              const flashAlpha = Math.pow(1 - expP / 0.28, 1.5);
              const flashR = maxRing * (0.55 + expP * 1.4);
              const flashGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, flashR);
              flashGrad.addColorStop(0, `rgba(255, 251, 235, ${Math.min(1, flashAlpha * 1.15)})`);
              flashGrad.addColorStop(0.28, `rgba(250, 204, 21, ${flashAlpha * 0.92})`);
              flashGrad.addColorStop(0.65, `rgba(249, 115, 22, ${flashAlpha * 0.55})`);
              flashGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
              ctx.fillStyle = flashGrad;
              ctx.beginPath();
              ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
              ctx.fill();
            }

            // Fast-expanding heat-distortion shockwave rings
            if (expP < 0.72) {
              const ringP = expP / 0.72;
              const ringAlpha = Math.max(0, 1 - ringP);
              ctx.strokeStyle = `rgba(255, 251, 235, ${ringAlpha * 0.75})`;
              ctx.lineWidth = Math.max(1.2, 8 * (1 - ringP));
              ctx.beginPath();
              ctx.arc(cx, cy, maxRing * Math.pow(ringP, 0.5), 0, Math.PI * 2);
              ctx.stroke();

              ctx.strokeStyle = `rgba(249, 115, 22, ${ringAlpha * 0.55})`;
              ctx.lineWidth = Math.max(1, 14 * (1 - ringP));
              ctx.beginPath();
              ctx.arc(cx, cy, maxRing * 0.85 * Math.pow(ringP, 0.55), 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (fx.weapon === 'LASER') {
          const p = elapsed / fx.duration;
          const x1 = fx.rect.left - fx.rect.width * 0.08;
          const y1 = fx.rect.top - fx.rect.height * 0.08;
          const x2 = fx.rect.left + fx.rect.width * 1.08;
          const y2 = fx.rect.top + fx.rect.height * 1.08;
          const beamProgress = Math.min(1, elapsed / 170);
          const bx = x1 + (x2 - x1) * beamProgress;
          const by = y1 + (y2 - y1) * beamProgress;
          const alpha = Math.max(0, 1 - p);

          ctx.save();
          ctx.lineCap = 'round';
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#0066FF';
          ctx.lineWidth = 14 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(bx, by);
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4 * (1 - p * 0.4);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();
        } else if (fx.weapon === 'VAPORIZE') {
          const p = elapsed / fx.duration;
          const cx = fx.rect.left + fx.rect.width / 2;
          const cy = fx.rect.top + fx.rect.height / 2;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - p) * 0.75})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(
            cx,
            cy,
            fx.rect.width * 0.52 * (1 + p * 0.12),
            fx.rect.height * 0.52 * (1 + p * 0.12),
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }

        nextEffects.push(fx);
      }
      effectsRef.current = nextEffects;

      // Render 6x6px textured Vaporize photo shards swirling upward into cyan/white micro-dust
      if (vaporShardsRef.current.length > 0 && baseCanvasRef.current) {
        const base = baseCanvasRef.current;
        const aliveShards: VaporShard[] = [];
        for (const s of vaporShardsRef.current) {
          if (s.delay > 0) {
            s.delay -= 1;
            ctx.save();
            ctx.drawImage(
              base,
              s.sx,
              s.sy,
              s.sw,
              s.sh,
              s.x - s.drawW / 2,
              s.y - s.drawH / 2,
              s.drawW,
              s.drawH
            );
            ctx.restore();
            aliveShards.push(s);
            continue;
          }

          s.age += 1;
          if (s.age >= s.maxAge) continue;
          const t = s.age / s.maxAge;
          s.vx = s.vx * 0.96 + Math.cos(s.age * 0.22 + s.swirlPhase) * s.swirlAmp * 0.24;
          s.vy = s.vy * 0.97 - 0.11;
          s.x += s.vx;
          s.y += s.vy;
          s.rotation += s.vRot;
          s.scale = Math.max(0.1, 1 - t * 0.85);
          s.alpha = Math.max(0, 1 - Math.pow(t, 1.35));

          if (!s.dustEmitted && t > 0.35 && particlesRef.current.length < 480) {
            s.dustEmitted = true;
            if (Math.random() < 0.45) {
              particlesRef.current.push({
                x: s.x,
                y: s.y,
                vx: s.vx * 0.6 + (Math.random() - 0.5) * 0.9,
                vy: s.vy * 0.7 - 0.6,
                size: 1.4 + Math.random() * 1.6,
                color: Math.random() > 0.35 ? '#22D3EE' : '#FFFFFF',
                alpha: 0.9,
                decay: 0.032 + Math.random() * 0.02,
                gravity: -0.04,
                drag: 0.96,
                kind: 'spark',
              });
            }
          }

          ctx.save();
          ctx.globalAlpha = s.alpha;
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rotation);
          ctx.scale(s.scale, s.scale);
          ctx.drawImage(
            base,
            s.sx,
            s.sy,
            s.sw,
            s.sh,
            -s.drawW / 2,
            -s.drawH / 2,
            s.drawW,
            s.drawH
          );
          if (t > 0.2) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(34, 211, 238, ${Math.min(0.65, t * 0.75)})`;
            ctx.fillRect(-s.drawW / 2, -s.drawH / 2, s.drawW, s.drawH);
          }
          ctx.restore();
          aliveShards.push(s);
        }
        vaporShardsRef.current = aliveShards;
      }

      const aliveParticles: Particle[] = [];
      const firePlumes: Particle[] = [];
      const emberStreaks: Particle[] = [];
      const otherParticles: Particle[] = [];

      for (const pt of particlesRef.current) {
        pt.prevX = pt.x;
        pt.prevY = pt.y;
        pt.vx *= pt.drag;
        pt.vy = pt.vy * pt.drag + pt.gravity;
        pt.x += pt.vx;
        pt.y += pt.vy;
        if (pt.grow) {
          pt.size += pt.grow;
        }
        if (pt.life !== undefined) {
          pt.life += 1;
        }
        pt.alpha -= pt.decay;

        if (pt.rotation !== undefined && pt.vRot !== undefined) {
          pt.rotation += pt.vRot;
        }

        if (pt.alpha <= 0.01) continue;
        aliveParticles.push(pt);

        if (pt.kind === 'fire_plume') {
          firePlumes.push(pt);
        } else if (pt.kind === 'ember') {
          emberStreaks.push(pt);
        } else {
          otherParticles.push(pt);
        }
      }
      particlesRef.current = aliveParticles;

      // Pass 1: Rolling smoke, vaporize pixels, laser wisps
      for (const pt of otherParticles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.alpha);
        if (pt.kind === 'smoke') {
          const r = pt.size / 2;
          const sg = ctx.createRadialGradient(pt.x, pt.y, r * 0.1, pt.x, pt.y, r);
          sg.addColorStop(0, 'rgba(24, 24, 27, 0.85)');
          sg.addColorStop(0.55, 'rgba(9, 9, 11, 0.55)');
          sg.addColorStop(1, 'rgba(9, 9, 11, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'pixel') {
          ctx.fillStyle = pt.color;
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rotation ?? 0);
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Pass 2: Volumetric Multi-Stage Fireballs with additive 'lighter' blending
      if (firePlumes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const pt of firePlumes) {
          const t = pt.maxLife ? Math.min(1, (pt.life ?? 0) / pt.maxLife) : 1 - pt.alpha;
          const r = pt.size / 2;
          const grad = ctx.createRadialGradient(pt.x, pt.y, r * 0.05, pt.x, pt.y, r);

          if (t < 0.22) {
            const a = 0.85 * (1 - t);
            grad.addColorStop(0, `rgba(255, 255, 255, ${a})`);
            grad.addColorStop(0.42, `rgba(253, 224, 71, ${a * 0.9})`);
            grad.addColorStop(0.75, `rgba(249, 115, 22, ${a * 0.55})`);
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          } else if (t < 0.52) {
            const a = 0.72 * (1 - t * 0.5);
            grad.addColorStop(0, `rgba(253, 224, 71, ${a})`);
            grad.addColorStop(0.45, `rgba(249, 115, 22, ${a * 0.85})`);
            grad.addColorStop(0.8, `rgba(220, 38, 38, ${a * 0.45})`);
            grad.addColorStop(1, 'rgba(24, 24, 27, 0)');
          } else if (t < 0.82) {
            const a = Math.max(0, (1 - t) * 1.4);
            grad.addColorStop(0, `rgba(249, 115, 22, ${a * 0.75})`);
            grad.addColorStop(0.5, `rgba(220, 38, 38, ${a * 0.65})`);
            grad.addColorStop(0.85, `rgba(24, 24, 27, ${a * 0.25})`);
            grad.addColorStop(1, 'rgba(24, 24, 27, 0)');
          } else {
            const a = Math.max(0, (1 - t) * 1.2);
            grad.addColorStop(0, `rgba(220, 38, 38, ${a * 0.45})`);
            grad.addColorStop(0.6, `rgba(24, 24, 27, ${a * 0.35})`);
            grad.addColorStop(1, 'rgba(24, 24, 27, 0)');
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Pass 3: High-velocity ember spark streaks
      if (emberStreaks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (const pt of emberStreaks) {
          const px = pt.prevX ?? pt.x - pt.vx;
          const py = pt.prevY ?? pt.y - pt.vy;
          ctx.globalAlpha = Math.max(0, pt.alpha);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = pt.size;
          ctx.beginPath();
          ctx.moveTo(px - pt.vx * 0.8, py - pt.vy * 0.8);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    renderedSize.width,
    renderedSize.height,
    commitScorchCrater,
    spawnExplosionParticles,
    triggerShake,
    onObjectDestroyed,
  ]);

  const findHitObject = (x: number, y: number): DetectedObject | null => {
    const intact = objectsRef.current.filter(
      (o) => !o.destroyed && !pendingIdsRef.current.has(o.id)
    );

    const exactMatches: { obj: DetectedObject; area: number }[] = [];
    for (const obj of intact) {
      const r = projectBox(obj.box_2d, renderedSize.width, renderedSize.height);
      if (x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height) {
        exactMatches.push({ obj, area: r.width * r.height });
      }
    }

    if (exactMatches.length > 0) {
      exactMatches.sort((a, b) => a.area - b.area);
      return exactMatches[0].obj;
    }

    let closest: DetectedObject | null = null;
    let closestArea = Infinity;
    const margin = 16;
    for (const obj of intact) {
      const r = projectBox(obj.box_2d, renderedSize.width, renderedSize.height);
      if (
        x >= r.left - margin &&
        x <= r.left + r.width + margin &&
        y >= r.top - margin &&
        y <= r.top + r.height + margin
      ) {
        const area = r.width * r.height;
        if (area < closestArea) {
          closestArea = area;
          closest = obj;
        }
      }
    }

    return closest;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const target = findHitObject(x, y);
    if (target) {
      triggerWeaponOnObject(target, x, y);
    } else {
      soundEngine.playMissTap();
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(a) * (1.2 + Math.random() * 2),
          vy: Math.sin(a) * (1.2 + Math.random() * 2),
          size: 3,
          color: '#57534E',
          alpha: 0.75,
          decay: 0.045,
          gravity: 0.08,
          drag: 0.94,
          kind: 'spark',
        });
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = findHitObject(x, y);
    hoveredIdRef.current = hit ? hit.id : null;
    canvas.style.cursor = hit ? 'crosshair' : 'default';
  };

  const handlePointerLeave = () => {
    hoveredIdRef.current = null;
  };

  return (
    <div
      ref={stageRef}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none ${
        isShaking ? 'animate-detonate-shake' : ''
      }`}
    >
      <div
        className="relative rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-[#27272A] bg-[#121215]"
        style={{
          width: renderedSize.width ? `${renderedSize.width}px` : '100%',
          height: renderedSize.height ? `${renderedSize.height}px` : '100%',
          maxWidth: '100%',
          maxHeight: '100%',
        }}
      >
        <img
          src={imageUrl}
          alt="Interactive destruction scene"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain block select-none pointer-events-none"
        />
        <canvas
          ref={damageCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={fxCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{ touchAction: 'none' }}
          className="absolute inset-0 w-full h-full block"
        />
      </div>
    </div>
  );
};
