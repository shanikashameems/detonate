import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  Camera,
  Crosshair,
  Flame,
  ImagePlus,
  Receipt,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  Zap,
  ArrowLeft,
} from 'lucide-react';
import { DestructionCanvas } from './components/DestructionCanvas';
import { ReceiptModal } from './components/ReceiptModal';
import { detectDeskObjects, prepareImageFile } from './services/geminiVision';
import { DetectedObject, WeaponType } from './types';
import { createDemoScene } from './utils/demoScene';
import { soundEngine } from './utils/soundEngine';

type AppPhase = 'LANDING' | 'SCANNING' | 'ARENA';

interface RoastToast {
  id: string;
  label: string;
  roast: string;
  value: number;
}

export default function App() {
  const [phase, setPhase] = useState<AppPhase>('LANDING');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [objects, setObjects] = useState<DetectedObject[]>([]);
  const [activeWeapon, setActiveWeapon] = useState<WeaponType>('SCORCH');
  const [showTargets, setShowTargets] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);
  const [roastToast, setRoastToast] = useState<RoastToast | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState<boolean>(false);
  const [sessionTimestamp, setSessionTimestamp] = useState<string>('');
  const [resetSignal, setResetSignal] = useState<number>(0);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const exporterRef = useRef<(() => Promise<string | null>) | null>(null);
  const roastTimerRef = useRef<number | null>(null);
  const receiptTimerRef = useRef<number | null>(null);

  const totalCount = objects.length;
  const destroyedCount = objects.filter((o) => o.destroyed).length;
  const stressLevel =
    totalCount > 0 ? Math.max(0, Math.round(((totalCount - destroyedCount) / totalCount) * 100)) : 100;
  const allDestroyed = totalCount > 0 && destroyedCount === totalCount;

  const formatTimestamp = () => {
    const now = new Date();
    return now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  useEffect(() => {
    return () => {
      if (roastTimerRef.current) window.clearTimeout(roastTimerRef.current);
      if (receiptTimerRef.current) window.clearTimeout(receiptTimerRef.current);
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleLaunchDemo = () => {
    setErrorToast(null);
    setRoastToast(null);
    setReceiptOpen(false);
    const demo = createDemoScene();
    setImageUrl(demo.dataUrl);
    setObjects(demo.objects);
    setSessionTimestamp(formatTimestamp());
    setResetSignal((n) => n + 1);
    setPhase('ARENA');
  };

  const handleImageSelection = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorToast(null);
    setRoastToast(null);
    setReceiptOpen(false);
    setPhase('SCANNING');

    try {
      const prepared = await prepareImageFile(file);
      setImageUrl(prepared.dataUrl);
      const detected = await detectDeskObjects(prepared.base64, prepared.mimeType);
      setObjects(detected);
      setSessionTimestamp(formatTimestamp());
      setResetSignal((n) => n + 1);
      setPhase('ARENA');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze this image.';
      setErrorToast(msg);
      setPhase('LANDING');
    }
  };

  const handleObjectDestroyed = useCallback((target: DetectedObject, weapon: WeaponType) => {
    setObjects((prev) => {
      const updated = prev.map((item) =>
        item.id === target.id
          ? {
              ...item,
              destroyed: true,
              destroyedBy: weapon,
              destroyedAt: Date.now(),
            }
          : item
      );

      const remaining = updated.filter((item) => !item.destroyed).length;
      if (remaining === 0 && updated.length > 0) {
        if (receiptTimerRef.current) window.clearTimeout(receiptTimerRef.current);
        receiptTimerRef.current = window.setTimeout(() => {
          setReceiptOpen(true);
        }, 1050);
      }

      return updated;
    });

    setRoastToast({
      id: `${target.id}_${Date.now()}`,
      label: target.label,
      roast: target.roast,
      value: target.estimated_value_usd,
    });

    if (roastTimerRef.current) window.clearTimeout(roastTimerRef.current);
    roastTimerRef.current = window.setTimeout(() => {
      setRoastToast(null);
    }, 4200);
  }, []);

  const handleResetCurrentDesk = () => {
    if (receiptTimerRef.current) window.clearTimeout(receiptTimerRef.current);
    setReceiptOpen(false);
    setRoastToast(null);
    setObjects((prev) =>
      prev.map((item) => ({
        ...item,
        destroyed: false,
        destroyedBy: undefined,
        destroyedAt: undefined,
      }))
    );
    setSessionTimestamp(formatTimestamp());
    setResetSignal((n) => n + 1);
  };

  const handleNewDesk = () => {
    if (receiptTimerRef.current) window.clearTimeout(receiptTimerRef.current);
    if (roastTimerRef.current) window.clearTimeout(roastTimerRef.current);
    setReceiptOpen(false);
    setRoastToast(null);
    setObjects([]);
    setImageUrl('');
    setPhase('LANDING');
  };

  const registerExporter = useCallback((fn: (() => Promise<string | null>) | null) => {
    exporterRef.current = fn;
  }, []);

  const exportEvidencePng = useCallback(async () => {
    if (!exporterRef.current) return null;
    return exporterRef.current();
  }, []);

  if (phase === 'LANDING' || phase === 'SCANNING') {
    return (
      <div className="min-h-dvh w-full bg-[#09090B] text-[#FAF8F4] flex flex-col justify-between p-5 sm:p-8">
        <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
          <span className="text-sm sm:text-base font-extrabold tracking-[0.06em] uppercase text-[#FAF8F4]">
            DETONATE // DESK
          </span>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-[#121215] border border-[#27272A] hover:border-[#FAF8F4] text-[#FAF8F4] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </header>

        <main className="w-full max-w-xl mx-auto my-auto py-8">
          {errorToast && (
            <div
              role="alert"
              className="mb-5 px-4 py-3.5 rounded-2xl bg-[#121215] border border-[#FAF8F4] text-[#FAF8F4] flex items-start justify-between gap-3 shadow-lg"
            >
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-[#FF4500] uppercase tracking-wider mb-0.5">
                  Vision Scan Notice
                </p>
                <p className="font-medium text-[#FAF8F4]/90">{errorToast}</p>
              </div>
              <button
                type="button"
                onClick={() => setErrorToast(null)}
                aria-label="Dismiss error"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full hover:bg-[#FAF8F4]/10 text-[#FAF8F4] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <section className="bg-[#121215] border border-[#27272A] rounded-3xl p-6 sm:p-10 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
            {phase === 'SCANNING' ? (
              <div className="py-10 flex flex-col items-center text-center">
                {imageUrl && (
                  <div className="w-full max-w-xs aspect-[4/3] rounded-2xl overflow-hidden border border-[#27272A] bg-[#09090B] mb-6 relative">
                    <img
                      src={imageUrl}
                      alt="Scanning scene"
                      className="w-full h-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-[#0066FF]/25 via-transparent to-[#09090B]/40 animate-pulse" />
                  </div>
                )}
                <div className="w-9 h-9 rounded-full border-2 border-[#27272A] border-t-[#FAF8F4] animate-spin mb-4" />
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#FAF8F4]">
                  LOCKING ONTO TARGETS
                </h1>
                <p className="text-xs sm:text-sm font-medium text-[#A1A1AA] mt-2 max-w-sm">
                  Gemini Vision is mapping every stressor in your photo for instant detonation.
                </p>
              </div>
            ) : (
              <>
                <p className="text-[11px] font-bold tracking-[0.16em] text-[#A1A1AA] uppercase">
                  UNIVERSAL STRESS RELIEF
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#FAF8F4] mt-2 [text-wrap:balance]">
                  Blow up whatever is stressing you out.
                </h1>
                <p className="text-sm sm:text-base font-medium text-[#A1A1AA] mt-3 leading-relaxed">
                  Snap or upload anything—traffic jams, textbook stacks, messy kitchens, or laptops—and unleash Scorch Bombs, Vaporizers, or Cobalt Lasers.
                </p>

                <div className="mt-8 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={handleLaunchDemo}
                    className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#FAF8F4] hover:bg-[#F3EFE6] active:scale-[0.99] text-[#09090B] text-sm font-bold tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
                  >
                    <Crosshair className="w-4 h-4 text-[#FF4500]" />
                    INSTANT DEMO DESK
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[50px] px-5 py-3 rounded-2xl bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] hover:border-[#FAF8F4] active:scale-[0.99] text-[#FAF8F4] text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-[#0066FF]" />
                      CAMERA CAPTURE
                    </button>

                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="min-h-[50px] px-5 py-3 rounded-2xl bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] hover:border-[#FAF8F4] active:scale-[0.99] text-[#FAF8F4] text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-[#FAF8F4]" />
                      UPLOAD PHOTO
                    </button>
                  </div>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageSelection}
                  className="hidden"
                />
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handleImageSelection}
                  className="hidden"
                />
              </>
            )}
          </section>
        </main>

        <footer className="w-full max-w-5xl mx-auto text-center text-[11px] font-medium text-[#71717A]">
          Scorch Bomb · Vaporize · Laser Slice · Zero physical property harmed
        </footer>
      </div>
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden bg-[#09090B] text-[#FAF8F4] flex flex-col">
      <header className="shrink-0 w-full border-b border-[#27272A] bg-[#09090B]/95 backdrop-blur-md px-3 sm:px-6 py-2.5 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleNewDesk}
              aria-label="Back to scene selector"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full bg-[#121215] border border-[#27272A] hover:border-[#FAF8F4] text-[#FAF8F4] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-extrabold tracking-[0.06em] uppercase whitespace-nowrap shrink-0 text-[#FAF8F4]">
              DETONATE // DESK
            </span>
          </div>

          <div className="hidden md:flex items-center gap-6 flex-1 max-w-md mx-4">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase whitespace-nowrap shrink-0 tabular-nums">
              <span className="text-[#A1A1AA]">DESTROYED:</span>
              <span className="text-[#FAF8F4]">
                {destroyedCount} / {totalCount}
              </span>
            </div>

            <div className="flex-1 flex flex-col gap-1 min-w-[140px]">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase tabular-nums">
                <span className="text-[#A1A1AA]">STRESS LEVEL</span>
                <span className={stressLevel === 0 ? 'text-[#0066FF]' : 'text-[#FF4500]'}>
                  {stressLevel}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#27272A] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${stressLevel}%`,
                    backgroundColor:
                      stressLevel > 50 ? '#FF4500' : stressLevel > 0 ? '#0066FF' : '#FAF8F4',
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowTargets((s) => !s)}
              className={`min-h-[38px] px-3 rounded-full text-[11px] font-bold tracking-wider uppercase border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                showTargets
                  ? 'bg-[#FAF8F4] text-[#09090B] border-[#FAF8F4]'
                  : 'bg-[#121215] text-[#FAF8F4] border-[#27272A] hover:border-[#FAF8F4]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">TARGETS:</span>
              <span>{showTargets ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full bg-[#121215] border border-[#27272A] hover:border-[#FAF8F4] text-[#FAF8F4] transition-colors shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleResetCurrentDesk}
              aria-label="Reset scene"
              className="min-h-[38px] px-3 rounded-full bg-[#121215] border border-[#27272A] hover:border-[#FAF8F4] text-[#FAF8F4] text-[11px] font-bold tracking-wider uppercase flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">RESET</span>
            </button>

            {destroyedCount > 0 && (
              <button
                type="button"
                onClick={() => setReceiptOpen(true)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#FAF8F4] hover:bg-[#F3EFE6] text-[#09090B] text-[11px] font-bold tracking-wider uppercase flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">FINISH & RECEIPT</span>
                <span className="sm:hidden">RECEIPT</span>
              </button>
            )}
          </div>
        </div>

        <div className="md:hidden mt-2 pt-2 border-t border-[#27272A] flex items-center justify-between gap-3">
          <div className="text-[11px] font-bold tracking-wider uppercase tabular-nums whitespace-nowrap">
            <span className="text-[#A1A1AA]">DESTROYED: </span>
            <span className="text-[#FAF8F4]">
              {destroyedCount}/{totalCount}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2 max-w-[190px]">
            <span className="text-[10px] font-bold tracking-wider uppercase text-[#A1A1AA] whitespace-nowrap">
              STRESS
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${stressLevel}%`,
                  backgroundColor:
                    stressLevel > 50 ? '#FF4500' : stressLevel > 0 ? '#0066FF' : '#FAF8F4',
                }}
              />
            </div>
            <span className="text-[11px] font-bold tabular-nums w-8 text-right text-[#FAF8F4]">
              {stressLevel}%
            </span>
          </div>
        </div>
      </header>

      <main className="relative flex-1 min-h-0 w-full flex items-center justify-center p-3 sm:p-5 pb-24">
        {roastToast && (
          <div
            key={roastToast.id}
            role="status"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)] sm:max-w-lg px-4 py-2.5 rounded-full bg-[#121215]/95 backdrop-blur-md text-[#FAF8F4] shadow-[0_12px_35px_rgba(0,0,0,0.65)] border border-[#FAF8F4]/35 flex items-center gap-3 pointer-events-none"
          >
            <span className="text-[10px] sm:text-[11px] font-extrabold tracking-wider uppercase text-[#FF4500] whitespace-nowrap shrink-0">
              {roastToast.label}
            </span>
            <span className="text-xs font-medium text-[#FAF8F4] truncate sm:whitespace-normal sm:line-clamp-2">
              {roastToast.roast}
            </span>
          </div>
        )}

        <div className="w-full h-full max-w-6xl mx-auto">
          <DestructionCanvas
            imageUrl={imageUrl}
            objects={objects}
            activeWeapon={activeWeapon}
            showTargets={showTargets}
            onObjectDestroyed={handleObjectDestroyed}
            onRegisterExporter={registerExporter}
            resetSignal={resetSignal}
          />
        </div>

        <nav
          aria-label="Weapon selector"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-24px)]"
        >
          <div className="flex items-center gap-1 p-1.5 rounded-full bg-[#121215]/95 backdrop-blur-md border border-[#27272A] shadow-[0_18px_48px_rgba(0,0,0,0.75)]">
            <button
              type="button"
              onClick={() => setActiveWeapon('SCORCH')}
              className={`min-h-[44px] px-3.5 sm:px-5 rounded-full text-[11px] sm:text-xs font-bold tracking-wider uppercase flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeWeapon === 'SCORCH'
                  ? 'bg-[#FF4500] text-[#FAF8F4] shadow-sm'
                  : 'text-[#A1A1AA] hover:text-[#FAF8F4]'
              }`}
            >
              <Flame className="w-4 h-4 shrink-0" />
              <span>SCORCH BOMB</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveWeapon('VAPORIZE')}
              className={`min-h-[44px] px-3.5 sm:px-5 rounded-full text-[11px] sm:text-xs font-bold tracking-wider uppercase flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeWeapon === 'VAPORIZE'
                  ? 'bg-[#FAF8F4] text-[#09090B] shadow-sm'
                  : 'text-[#A1A1AA] hover:text-[#FAF8F4]'
              }`}
            >
              <Atom className="w-4 h-4 shrink-0" />
              <span>VAPORIZE</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveWeapon('LASER')}
              className={`min-h-[44px] px-3.5 sm:px-5 rounded-full text-[11px] sm:text-xs font-bold tracking-wider uppercase flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeWeapon === 'LASER'
                  ? 'bg-[#0066FF] text-[#FAF8F4] shadow-sm'
                  : 'text-[#A1A1AA] hover:text-[#FAF8F4]'
              }`}
            >
              <Zap className="w-4 h-4 shrink-0" />
              <span>LASER SLICE</span>
            </button>
          </div>
        </nav>
      </main>

      <ReceiptModal
        isOpen={receiptOpen}
        objects={objects}
        timestamp={sessionTimestamp}
        onExportPng={exportEvidencePng}
        onNewDesk={handleNewDesk}
        onClose={() => setReceiptOpen(false)}
        allDestroyed={allDestroyed}
      />
    </div>
  );
}
