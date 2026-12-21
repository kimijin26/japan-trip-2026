import React, { useEffect, useState } from 'react';
import { ExternalLink, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

const DISMISS_KEY = 'jp26_install_dismissed_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function useStandaloneState() {
  const [isStandalone, setIsStandalone] = useState(false);
  const [isWeChat, setIsWeChat] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const checkStandalone = () => {
      const mql = window.matchMedia?.('(display-mode: standalone)')?.matches;
      const iosStandalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsStandalone(Boolean(mql || iosStandalone));
    };
    checkStandalone();
    setIsWeChat(/MicroMessenger/i.test(navigator.userAgent));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', checkStandalone);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', checkStandalone);
    };
  }, []);

  const triggerNativeInstall = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsStandalone(true);
      return true;
    }
    return false;
  };

  return {
    isStandalone,
    isWeChat,
    canNativeInstall: Boolean(deferredPrompt),
    triggerNativeInstall,
  };
}

export const InstallAppBanner: React.FC<{ onOpenGuide: () => void }> = ({ onOpenGuide }) => {
  const { isStandalone, isWeChat, canNativeInstall, triggerNativeInstall } = useStandaloneState();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isStandalone) return null;

  if (isWeChat) {
    return (
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-[#A65E09]/30 bg-[#A65E09]/[0.08] px-3.5 py-2.5 text-[12.5px] text-[#7D4604]">
        <div className="flex min-w-0 items-start gap-2">
          <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-[#A65E09]" />
          <span className="leading-snug">
            正在微信内打开 · 点右上角「···」选「在默认浏览器中打开」即可安装到手机桌面
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenGuide}
          className="shrink-0 rounded-lg bg-[#A65E09] px-2.5 py-1 text-[11.5px] font-medium text-white"
        >
          教程
        </button>
      </div>
    );
  }

  if (dismissed) return null;

  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-[#264673]/25 bg-[#264673]/[0.05] px-3.5 py-2.5">
      <button
        type="button"
        onClick={async () => {
          if (canNativeInstall) {
            const ok = await triggerNativeInstall();
            if (ok) return;
          }
          onOpenGuide();
        }}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <img
          src="./icon-192.png?v=2"
          alt="日本跨年行程图标"
          width={36}
          height={36}
          className="h-9 w-9 shrink-0 rounded-[9px] border border-[#E5E0D5] object-cover"
        />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[#1A1916]">添加到手机桌面，当独立 App 用</p>
          <p className="truncate text-[11.5px] text-[#5E5A51]">
            无浏览器地址栏 · 地铁飞机离线也能打开
          </p>
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={async () => {
            if (canNativeInstall) {
              const ok = await triggerNativeInstall();
              if (ok) return;
            }
            onOpenGuide();
          }}
          className="rounded-lg bg-[#264673] px-2.5 py-1 text-[12px] font-medium text-white"
        >
          安装
        </button>
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            try {
              localStorage.setItem(DISMISS_KEY, '1');
            } catch {
              // Ignore
            }
          }}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6E695F] active:bg-[#EFECE4]"
          aria-label="暂不显示"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const InstallAppSheet: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { canNativeInstall, triggerNativeInstall } = useStandaloneState();

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="安装到手机桌面（全屏独立 App）"
      subtitle="免 App Store、永不过期，桌面生成图标，离线也可查行程"
      footer={
        <div className="flex gap-2">
          {canNativeInstall && (
            <button
              type="button"
              onClick={async () => {
                const ok = await triggerNativeInstall();
                if (ok) onClose();
              }}
              className="flex-1 rounded-xl bg-[#266041] py-2.5 text-[14px] font-medium text-white"
            >
              一键安装到桌面
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
          >
            我知道了
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] p-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#264673] text-[13px] font-bold text-white">
            1
          </div>
          <div className="text-[13.5px] leading-relaxed text-[#1A1916]">
            若在微信内点开，先点右上角「···」→ 选 <strong>「在默认浏览器中打开」</strong>（iPhone 会自动跳到 Safari）。
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] p-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#264673] text-[13px] font-bold text-white">
            2
          </div>
          <div className="flex-1 text-[13.5px] leading-relaxed text-[#1A1916]">
            点 Safari 底部中间的 <strong>「分享」按钮</strong>{' '}
            <Share className="inline-block h-4 w-4 align-text-bottom text-[#264673]" />{' '}
            （方框向上箭头；安卓 Chrome 点右上角「⋮」菜单）。
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] p-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#264673] text-[13px] font-bold text-white">
            3
          </div>
          <div className="flex-1 text-[13.5px] leading-relaxed text-[#1A1916]">
            下滑点击{' '}
            <PlusSquare className="inline-block h-4 w-4 align-text-bottom text-[#264673]" />{' '}
            <strong>「添加到主屏幕」</strong> → 右上角点 <strong>「添加」</strong>
            ，桌面即生成无边框独立 App（飞机/地铁断网也能离线看）。
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[#266041]/[0.07] px-3 py-2.5 text-[12px] text-[#266041]">
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>装好后建议直接从桌面图标打开，解锁一次就会记住身份与口令。</span>
        </div>
      </div>
    </BottomSheet>
  );
};
