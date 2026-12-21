import React, { useMemo, useState } from 'react';
import {
  Camera,
  Cloud,
  ExternalLink,
  Mountain,
  RefreshCw,
  Wind,
} from 'lucide-react';
import {
  FUJI_LINKS,
  type FujiDayForecast,
  type FujiForecastBundle,
} from '../lib/fujiWeather';

interface FujiForecastCardProps {
  forecast: FujiForecastBundle | null;
  loading: boolean;
  onRefresh: () => void;
  defaultDate?: string; // Defaults to 2026-12-30 (core Fuji sightseeing day)
  compact?: boolean;
}

const KEY_TRIP_DATES = ['2026-12-29', '2026-12-30', '2026-12-31'];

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

export const FujiForecastCard: React.FC<FujiForecastCardProps> = ({
  forecast,
  loading,
  onRefresh,
  defaultDate = '2026-12-30',
  compact = false,
}) => {
  const selectableDays = useMemo<FujiDayForecast[]>(() => {
    if (!forecast?.days.length) return [];
    const tripHits = forecast.days.filter((d) => KEY_TRIP_DATES.includes(d.date));
    if (tripHits.length > 0) return tripHits;
    return forecast.days.slice(0, 4);
  }, [forecast]);

  const initialDate = useMemo(() => {
    if (selectableDays.some((d) => d.date === defaultDate)) return defaultDate;
    return selectableDays[0]?.date || defaultDate;
  }, [selectableDays, defaultDate]);

  const [activeDate, setActiveDate] = useState<string>(initialDate);

  const selectedDay =
    selectableDays.find((d) => d.date === activeDate) ||
    selectableDays.find((d) => d.date === defaultDate) ||
    selectableDays[0];

  const tone = selectedDay ? scoreTone(selectedDay.compositeScore) : scoreTone(7);

  return (
    <section className="rounded-2xl border border-[#D8D1C2] bg-white p-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Mountain className="h-4 w-4 shrink-0 text-[#264673]" aria-hidden="true" />
            <h3 className="text-[14.5px] font-semibold text-[#1A1916]">
              富士山见山指数 · 每日自动监测
            </h3>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#5E5A51]">
            JMA 日本气象厅 + ECMWF 欧洲中心 + GFS 三模型交叉校验
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="立即重测富士山天气"
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#DCD6C8] bg-[#FAF9F5] px-2.5 py-1 text-[11.5px] font-medium text-[#264673] active:bg-[#EFECE4] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {loading ? '检测中' : '重测'}
        </button>
      </div>

      {/* Trip Target Date Selector (12/29, 12/30 core, 12/31) */}
      {selectableDays.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {selectableDays.map((d) => {
            const active = selectedDay?.date === d.date;
            const isCore = d.date === '2026-12-30';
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
                  {isCore && (
                    <span
                      className={`rounded px-1 py-px text-[9.5px] leading-none ${
                        active ? 'bg-white/20 text-white' : 'bg-[#264673]/12 text-[#264673]'
                      }`}
                    >
                      主日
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
          {loading ? '正在拉取日本气象厅 JMA、ECMWF、GFS 三模型数据…' : '暂未获取到富士山预报，点右上角「重测」刷新'}
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {/* Primary Score Summary */}
          <div className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${tone.bg} ${tone.border}`}>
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
              <div className="mt-0.5 text-[10.5px] text-[#5E5A51]">综合见山指数</div>
            </div>
          </div>

          {/* 3-Model Breakdown Row */}
          <div className="tnum grid grid-cols-3 gap-1.5 text-center text-[11.5px]">
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">JMA 日本气象厅</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.jmaScore !== null ? `${selectedDay.jmaScore} / 10` : '待更新'}
              </div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">ECMWF 欧洲中心</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.ecmwfScore !== null ? `${selectedDay.ecmwfScore} / 10` : '待更新'}
              </div>
            </div>
            <div className="rounded-lg bg-[#FAF9F5] px-2 py-1.5">
              <div className="text-[10.5px] text-[#5E5A51]">GFS 美国气象</div>
              <div className="mt-0.5 font-semibold text-[#1A1916]">
                {selectedDay.gfsScore !== null ? `${selectedDay.gfsScore} / 10` : '待更新'}
              </div>
            </div>
          </div>

          {/* Hourly Sightseeing Windows (06:00 / 09:00 / 12:00 / 15:00) */}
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
                      <Cloud className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>低{slot.lowCloud}%</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Lake Yamanaka Morning Reflection (逆富士) Wind Strip */}
          <div className="flex items-center gap-2 rounded-xl bg-[#FAF6EC] px-3 py-2 text-[12px] text-[#574221]">
            <Wind className="h-3.5 w-3.5 shrink-0 text-[#A65E09]" aria-hidden="true" />
            <span className="tnum">山中湖清晨逆富士：{selectedDay.reflectionLabel}</span>
          </div>

          {/* Authoritative Cross-Check Links (fuji-san.info + Live Cam + JMA) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href={FUJI_LINKS.fujisanInfo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#264673] px-2.5 py-1 text-[11.5px] font-medium text-white active:opacity-90"
            >
              fuji-san.info 富士见预报
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={FUJI_LINKS.liveCamera}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#266041]/30 bg-[#266041]/[0.08] px-2.5 py-1 text-[11.5px] font-medium text-[#266041] active:bg-[#266041]/15"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              河口湖/山中湖实时监控
            </a>
            <a
              href={FUJI_LINKS.jmaYamanashi}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1 text-[11.5px] font-medium text-[#5E5A51] active:bg-[#EFECE4]"
            >
              JMA 官网
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          {forecast && (
            <p className="tnum text-[10.5px] text-[#8A8478]">
              上次检测：{forecast.fetchedJstDate} {forecast.fetchedJstTime}（日本时间 · 每日打开自动刷新，临行当天请以实时监控为准）
            </p>
          )}
        </div>
      )}
    </section>
  );
};
