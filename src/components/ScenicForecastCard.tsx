import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Cloud,
  ExternalLink,
  Mountain,
  RefreshCw,
  Sparkles,
  Sunset,
  Wind,
} from 'lucide-react';
import {
  SCENIC_SPOTS,
  type ScenicDayForecast,
  type ScenicForecastBundle,
  type ScenicSpotId,
} from '../lib/scenicWeather';

interface ScenicForecastCardProps {
  spotId: ScenicSpotId;
  forecast: ScenicForecastBundle | null | undefined;
  loading: boolean;
  onRefresh: () => void;
  defaultDate?: string;
  compact?: boolean;
  switcher?: {
    options: Array<{ id: ScenicSpotId; label: string }>;
    activeId: ScenicSpotId;
    onChange: (id: ScenicSpotId) => void;
  };
}

function scoreTone(score: number): {
  bg: string;
  text: string;
  border: string;
} {
  if (score >= 8) {
    return {
      bg: 'bg-[#266041]/10',
      text: 'text-[#266041]',
      border: 'border-[#266041]/25',
    };
  }
  if (score >= 5) {
    return {
      bg: 'bg-[#A65E09]/10',
      text: 'text-[#A65E09]',
      border: 'border-[#A65E09]/25',
    };
  }
  return {
    bg: 'bg-[#B23226]/10',
    text: 'text-[#B23226]',
    border: 'border-[#B23226]/25',
  };
}

function SpotIcon({ spotId }: { spotId: ScenicSpotId }) {
  if (spotId === 'tokyoView') {
    return <Sunset className="h-4 w-4 shrink-0 text-[#A65E09]" aria-hidden="true" />;
  }
  if (spotId === 'hakodate') {
    return <Sparkles className="h-4 w-4 shrink-0 text-[#264673]" aria-hidden="true" />;
  }
  return <Mountain className="h-4 w-4 shrink-0 text-[#264673]" aria-hidden="true" />;
}

export const ScenicForecastCard: React.FC<ScenicForecastCardProps> = ({
  spotId,
  forecast,
  loading,
  onRefresh,
  defaultDate,
  compact = false,
  switcher,
}) => {
  const cfg = SCENIC_SPOTS[spotId];
  const targetDefaultDate = defaultDate || cfg.coreDate;

  const badgeByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const kd of cfg.keyDates) {
      if (kd.badge) map.set(kd.date, kd.badge);
    }
    return map;
  }, [cfg.keyDates]);

  const selectableDays = useMemo<ScenicDayForecast[]>(() => {
    if (!forecast?.days.length) return [];
    const targetDateSet = new Set(cfg.keyDates.map((k) => k.date));
    const tripHits = forecast.days.filter((d) => targetDateSet.has(d.date));
    if (tripHits.length > 0) return tripHits;
    return forecast.days.slice(-3);
  }, [forecast, cfg.keyDates]);

  const initialDate = useMemo(() => {
    if (selectableDays.some((d) => d.date === targetDefaultDate)) return targetDefaultDate;
    return selectableDays[0]?.date || targetDefaultDate;
  }, [selectableDays, targetDefaultDate]);

  const [activeDate, setActiveDate] = useState<string>(initialDate);

  useEffect(() => {
    setActiveDate(initialDate);
  }, [spotId, initialDate]);

  const selectedDay =
    selectableDays.find((d) => d.date === activeDate) ||
    selectableDays.find((d) => d.date === targetDefaultDate) ||
    selectableDays[0];

  const tone = selectedDay ? scoreTone(selectedDay.compositeScore) : scoreTone(7);
  const gridColsClass =
    selectableDays.length === 1
      ? 'grid-cols-1'
      : selectableDays.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

  return (
    <section className="rounded-2xl border border-[#D8D1C2] bg-white p-4">
      {/* Optional Spot Switcher (e.g. Day 8 Toya Morning / Hakodate Night, or Weather Drawer 4-spot bar) */}
      {switcher && switcher.options.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5 rounded-xl bg-[#F6F4EE] p-1">
          {switcher.options.map((opt) => {
            const isActive = opt.id === switcher.activeId;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => switcher.onChange(opt.id)}
                className={`min-h-[32px] flex-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#264673] text-white shadow-[0_1px_4px_rgba(38,70,115,0.2)]'
                    : 'text-[#5E5A51] active:bg-[#E8E3D8]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <SpotIcon spotId={spotId} />
            <h3 className="text-[14.5px] font-semibold text-[#1A1916]">{cfg.title}</h3>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#5E5A51]">
            {cfg.locationLabel} · JMA + ECMWF + GFS 三模型校验
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label={`立即重测${cfg.shortName}天气`}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#DCD6C8] bg-[#FAF9F5] px-2.5 py-1 text-[11.5px] font-medium text-[#264673] active:bg-[#EFECE4] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? '检测中' : '重测'}
        </button>
      </div>

      {/* Trip Target Date Selector */}
      {selectableDays.length > 0 && (
        <div className={`mt-3 grid gap-2 ${gridColsClass}`}>
          {selectableDays.map((d) => {
            const active = selectedDay?.date === d.date;
            const badge = badgeByDate.get(d.date);
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setActiveDate(d.date)}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-colors ${
                  active
                    ? 'border-[#264673] bg-[#264673] text-white'
                    : 'border-[#E5E0D5] bg-[#FAF9F5] text-[#1A1916] active:bg-[#EFECE4]'
                }`}
              >
                <span className="tnum flex items-center gap-1 whitespace-nowrap text-[11.5px] font-medium">
                  <span>{d.shortDate}</span>
                  {badge && (
                    <span
                      className={`rounded px-1 py-px text-[9.5px] leading-none ${
                        active ? 'bg-white/20 text-white' : 'bg-[#264673]/12 text-[#264673]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </span>
                <span
                  className={`tnum mt-0.5 text-[13px] font-bold leading-none ${
                    active
                      ? 'text-white'
                      : d.compositeScore >= 8
                        ? 'text-[#266041]'
                        : d.compositeScore >= 5
                          ? 'text-[#A65E09]'
                          : 'text-[#B23226]'
                  }`}
                >
                  {d.compositeScore}/10
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!selectedDay ? (
        <div className="mt-3 rounded-xl bg-[#FAF9F5] p-4 text-center text-[12.5px] text-[#5E5A51]">
          {loading
            ? `正在拉取 ${cfg.shortName} JMA、ECMWF、GFS 三模型数据…`
            : `暂未获取到${cfg.shortName}预报，点右上角「重测」刷新`}
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {/* Primary Score Summary */}
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${tone.bg} ${tone.border}`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`text-[14px] font-semibold ${tone.text}`}>
                  {selectedDay.shortDate} {selectedDay.verdict}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[#5E5A51]">
                <span className="tnum font-medium text-[#1A1916]">
                  气温 {selectedDay.minC}° ~ {selectedDay.maxC}°C
                </span>
                <span>·</span>
                <span
                  className={`font-medium ${
                    selectedDay.confidenceLevel === 'high'
                      ? 'text-[#266041]'
                      : selectedDay.confidenceLevel === 'medium'
                        ? 'text-[#A65E09]'
                        : 'text-[#B23226]'
                  }`}
                >
                  {selectedDay.confidenceLabel}
                </span>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className={`tnum text-[24px] font-bold leading-none ${tone.text}`}>
                {selectedDay.compositeScore}
                <span className="text-[12px] font-medium opacity-75">/10</span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-[#5E5A51]">{cfg.scoreLabel}</div>
            </div>
          </div>

          {/* 3-Model Breakdown Row */}
          <div className="tnum grid grid-cols-3 gap-1.5 text-center text-[11.5px]">
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">JMA 日本气象厅</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.jmaScore !== null
                  ? `${selectedDay.jmaScore} / 10`
                  : selectedDay.jmaOutOfRange
                    ? '临近10天接入'
                    : '待更新'}
              </div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">ECMWF 欧洲中心</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.ecmwfScore !== null ? `${selectedDay.ecmwfScore} / 10` : '临近更新'}
              </div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">GFS 美国气象</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.gfsScore !== null ? `${selectedDay.gfsScore} / 10` : '待更新'}
              </div>
            </div>
          </div>

          {/* Hourly Sightseeing Windows */}
          <div className="grid grid-cols-4 gap-1.5">
            {selectedDay.slots.map((slot) => {
              const st = scoreTone(slot.score);
              return (
                <div
                  key={slot.hourLabel}
                  className="rounded-xl border border-[#EFECE4] bg-[#FAF9F5] p-2 text-center"
                >
                  <div className="tnum text-[11px] font-semibold text-[#264673]">
                    {slot.hourLabel}
                  </div>
                  <div className="truncate text-[10px] text-[#5E5A51]">{slot.slotName}</div>
                  <div className={`tnum mt-1 text-[14px] font-bold leading-none ${st.text}`}>
                    {slot.score}/10
                  </div>
                  <div className="tnum mt-1 text-[11px] font-medium text-[#1A1916]">
                    {slot.tempC}°C
                  </div>
                  {!compact && (
                    <div className="tnum mt-0.5 flex items-center justify-center gap-0.5 text-[10px] text-[#6E695F]">
                      <Cloud className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>低{slot.lowCloud}%</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Spot-Specific Wind / Reflection / Ropeway / Summit Insight Strip */}
          <div
            className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[12px] leading-snug ${
              selectedDay.insightTone === 'alert'
                ? 'border border-[#B23226]/20 bg-[#B23226]/[0.06] text-[#8F261C]'
                : selectedDay.insightTone === 'good'
                  ? 'bg-[#266041]/[0.07] text-[#1F4F35]'
                  : 'bg-[#FAF6EC] text-[#574221]'
            }`}
          >
            {selectedDay.insightTone === 'alert' ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B23226]" aria-hidden="true" />
            ) : (
              <Wind
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                  selectedDay.insightTone === 'good' ? 'text-[#266041]' : 'text-[#A65E09]'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="tnum">
              <strong className="font-semibold">{selectedDay.insightTitle}：</strong>
              {selectedDay.insightText}
            </span>
          </div>

          {/* Authoritative Live Cam & Official Links */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {cfg.links.map((lk) => (
              <a
                key={lk.url}
                href={lk.url}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  lk.variant === 'primary'
                    ? 'inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#264673] px-2.5 py-1 text-[11.5px] font-medium text-white active:opacity-90'
                    : lk.variant === 'camera'
                      ? 'inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#266041]/30 bg-[#266041]/[0.08] px-2.5 py-1 text-[11.5px] font-medium text-[#266041] active:bg-[#266041]/15'
                      : 'inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1 text-[11.5px] font-medium text-[#5E5A51] active:bg-[#EFECE4]'
                }
              >
                {lk.variant === 'camera' && <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                {lk.label}
                {lk.variant !== 'camera' && <ExternalLink className="h-3 w-3" aria-hidden="true" />}
              </a>
            ))}
          </div>

          {forecast && (
            <p className="tnum text-[10.5px] text-[#8A8478]">
              上次检测：{forecast.fetchedJstDate} {forecast.fetchedJstTime}（日本时间 · 每日打开自动刷新，临行当天请结合实时监控）
            </p>
          )}
        </div>
      )}
    </section>
  );
};
