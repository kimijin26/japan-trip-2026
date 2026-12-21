import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-scrim fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="animate-sheet flex max-h-[88dvh] w-full max-w-[540px] flex-col rounded-t-[20px] bg-[#FFFFFF] shadow-[0_12px_40px_rgba(26,25,22,0.18)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-[#DCD6C8]" />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-[#EFECE4] px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold leading-snug text-[#1A1916]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] leading-snug text-[#5E5A51]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F6F4EE] text-[#5E5A51] transition-colors active:bg-[#E5E0D5]"
            aria-label="关闭"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && (
          <div className="border-t border-[#EFECE4] bg-[#FAF9F5] px-4 py-3 pb-safe sm:rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
