import React, { useState } from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { useTrip } from '../lib/tripStore';
import type { Traveler } from '../types/trip';

export const LockScreen: React.FC = () => {
  const { unlock, isCloudMode } = useTrip();
  const [passcode, setPasscode] = useState('');
  const [who, setWho] = useState<Traveler>('东东');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await unlock(passcode, who);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || '口令验证失败');
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F4EE] px-5 py-10">
      <div className="w-full max-w-[390px] rounded-2xl border border-[#E5E0D5] bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <img
            src="./icon-192.png?v=2"
            alt="日本跨年行程图标"
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 rounded-[12px] border border-[#E5E0D5] object-cover shadow-xs"
          />
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#1A1916]">
              日本跨年行程助手
            </h1>
            <p className="text-[12px] text-[#5E5A51]">
              双人私密协作 · 请输入共享口令解锁
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#1A1916]">
              我是
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['东东', '知怡'] as Traveler[]).map((name) => {
                const active = who === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setWho(name)}
                    className={`rounded-xl border py-2.5 text-[15px] font-medium transition ${
                      active
                        ? 'border-[#264673] bg-[#264673] text-white'
                        : 'border-[#E5E0D5] bg-[#FAF9F5] text-[#1A1916]'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="trip-passcode" className="mb-1.5 block text-[13px] font-medium text-[#1A1916]">
              共享口令
            </label>
            <input
              id="trip-passcode"
              type="password"
              inputMode="text"
              autoComplete="current-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="输入口令（解锁后本机自动记住）"
              className="input-base tnum tracking-wider"
              autoFocus
            />
          </div>

          {error && (
            <p className="rounded-lg border border-[#B23226]/25 bg-[#B23226]/6 px-3 py-2 text-[13px] text-[#B23226]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !passcode.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#264673] py-3 text-[15px] font-medium text-white transition active:scale-[0.99] disabled:opacity-50"
          >
            <span>{submitting ? '正在解锁…' : '解锁进入行程'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-5 flex items-start gap-2 rounded-xl bg-[#F6F4EE] px-3 py-2.5 text-[12px] leading-relaxed text-[#5E5A51]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#266041]" />
          <div>
            {isCloudMode ? (
              <span>已启用云端严格口令锁，解锁前不会加载任何行程、酒店或地址数据。</span>
            ) : (
              <span>
                当前为本地预览模式（请输入已设定的 4 位口令；接入 Supabase 后将由云端数据库鉴权）。
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
