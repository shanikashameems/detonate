import React, { useState } from 'react';
import { Download, RotateCcw, X, CheckCircle2 } from 'lucide-react';
import { DetectedObject } from '../types';

interface ReceiptModalProps {
  isOpen: boolean;
  objects: DetectedObject[];
  timestamp: string;
  onExportPng: () => Promise<string | null>;
  onNewDesk: () => void;
  onClose?: () => void;
  allDestroyed: boolean;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  isOpen,
  objects,
  timestamp,
  onExportPng,
  onNewDesk,
  onClose,
  allDestroyed,
}) => {
  const [exporting, setExporting] = useState(false);

  if (!isOpen) return null;

  const destroyedItems = objects.filter((o) => o.destroyed);
  const totalDamage = destroyedItems.reduce((sum, o) => sum + o.estimated_value_usd, 0);
  const neutralizedPct =
    objects.length > 0 ? Math.round((destroyedItems.length / objects.length) * 100) : 100;

  const handleDownload = async () => {
    setExporting(true);
    try {
      const dataUrl = await onExportPng();
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.download = `detonate-desk-evidence-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setExporting(false);
    }
  };

  const weaponName = (weapon?: string) => {
    if (weapon === 'VAPORIZE') return 'Vaporized';
    if (weapon === 'LASER') return 'Laser Sliced';
    return 'Scorched';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/80 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="relative w-full max-w-md my-auto bg-[#FAF8F4] text-[#09090B] rounded-3xl border border-[#27272A] shadow-[0_32px_90px_rgba(0,0,0,0.65)] overflow-hidden">
        <div className="bg-[#09090B] text-[#FAF8F4] px-6 pt-6 pb-5 border-b border-[#27272A]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#FAF8F4]/70 uppercase">
                DETONATE // DESK
              </p>
              <h2 id="receipt-title" className="text-xl font-extrabold tracking-tight mt-1">
                Incident Summary
              </h2>
            </div>

            {onClose && !allDestroyed && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Return to scene"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#18181B] border border-[#27272A] hover:border-[#FAF8F4] text-[#FAF8F4] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#27272A]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF4500] text-[#FAF8F4] text-[11px] font-bold tracking-wider uppercase">
              <CheckCircle2 className="w-3.5 h-3.5" />
              STRESS NEUTRALIZED: {neutralizedPct}%
            </span>
            <span className="text-[11px] font-medium text-[#FAF8F4]/75 tabular-nums">
              {timestamp}
            </span>
          </div>
        </div>

        <div className="px-6 py-5 max-h-[42dvh] overflow-y-auto divide-y divide-[#E4DFD5]">
          {destroyedItems.length === 0 ? (
            <p className="py-6 text-sm text-[#57534E] text-center font-medium">
              No targets were neutralized yet.
            </p>
          ) : (
            destroyedItems.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#09090B] truncate">
                    {item.label}
                  </p>
                  <p className="text-xs font-medium text-[#57534E] mt-0.5">
                    {weaponName(item.destroyedBy)} · {item.roast}
                  </p>
                </div>
                <span className="text-sm font-bold text-[#09090B] tabular-nums shrink-0">
                  ${item.estimated_value_usd.toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="bg-[#F3EFE6] border-t border-[#E4DFD5] px-6 py-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs font-bold tracking-wider text-[#57534E] uppercase">
              ESTIMATED PROPERTY DAMAGE
            </span>
            <span className="text-2xl font-extrabold text-[#09090B] tabular-nums">
              ${totalDamage.toLocaleString()}
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              disabled={exporting}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] active:scale-[0.99] text-[#FAF8F4] text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'GENERATING PNG...' : 'DOWNLOAD EVIDENCE (PNG)'}
            </button>

            <button
              type="button"
              onClick={onNewDesk}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#09090B] hover:bg-[#18181B] active:scale-[0.99] text-[#FAF8F4] text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              NEW SCENE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
