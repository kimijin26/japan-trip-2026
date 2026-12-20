import React, { useEffect } from 'react';
import { Copy, MapPin, X } from 'lucide-react';
import { buildMapsUrl, copyToClipboard } from '../lib/maps';
import { useTrip } from '../lib/tripStore';

export interface TaxiCardTarget {
  cnName: string;
  jpName: string;
  romaji?: string;
  jpAddress: string;
  mapsQuery?: string;
}

interface TaxiCardModalProps {
  target: TaxiCardTarget | null;
  onClose: () => void;
}

export const TaxiCardModal: React.FC<TaxiCardModalProps> = ({ target, onClose }) => {
  const { showToast } = useTrip();

  useEffect(() => {
    if (!target) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [target, onClose]);

  if (!target) return null;

  const handleCopy = async () => {
    const ok = await copyToClipboard(`${target.jpName}\n${target.jpAddress}`);
    showToast(ok ? '已复制日文名称与地址' : '复制失败，请手动长按', ok ? 'success' : 'warn');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#1A1916] px-6 py-8 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="日文打车大字卡"
    >
      <div className="flex items-center justify-between">
        <span className="rounded-full border border-white/20 px-3 py-1 text-[13px] text-white/80">
          運転手さんへ · 请带我们到这里
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white"
          aria-label="关闭打车卡"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="my-auto space-y-5 py-6">
        <p className="text-[16px] text-white/70">ここまでお願いします（请送我们到这个地址）：</p>
        <h2 className="text-[32px] font-bold leading-tight tracking-tight sm:text-[40px]">
          {target.jpName}
        </h2>
        <div className="rounded-2xl border border-white/20 bg-white/8 p-4">
          <p className="text-[22px] font-semibold leading-snug tracking-wide sm:text-[26px]">
            {target.jpAddress}
          </p>
        </div>
        <div className="space-y-1 text-[14px] text-white/70">
          <p>{target.cnName}</p>
          {target.romaji && <p className="text-[13px] text-white/55">{target.romaji}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pb-safe">
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center justify-center gap-2 rounded-xl bg-white/14 py-3.5 text-[15px] font-medium text-white active:bg-white/20"
        >
          <Copy className="h-4 w-4" />
          复制日文地址
        </button>
        <a
          href={buildMapsUrl(target.mapsQuery, `${target.jpName} ${target.jpAddress}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-[#264673] py-3.5 text-[15px] font-medium text-white"
        >
          <MapPin className="h-4 w-4" />
          Google Maps
        </a>
      </div>
    </div>
  );
};
