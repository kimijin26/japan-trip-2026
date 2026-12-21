import React from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { FujiForecastCard } from './FujiForecastCard';
import type { FujiForecastBundle } from '../lib/fujiWeather';
import { WEATHER_CITIES, weatherCodeLabel, type CityWeatherData } from '../lib/weather';
import type { WeatherCityId } from '../types/trip';

interface WeatherDrawerProps {
  open: boolean;
  onClose: () => void;
  weather: Partial<Record<WeatherCityId, CityWeatherData>>;
  loading: boolean;
  onRefresh: () => void;
  highlightCity?: WeatherCityId;
  fujiForecast: FujiForecastBundle | null;
  fujiLoading: boolean;
  onRefreshFuji: () => void;
}

const CITY_ORDER: WeatherCityId[] = ['fuji', 'tokyo', 'sapporo', 'toya', 'hakodate'];

export const WeatherDrawer: React.FC<WeatherDrawerProps> = ({
  open,
  onClose,
  weather,
  loading,
  onRefresh,
  highlightCity,
  fujiForecast,
  fujiLoading,
  onRefreshFuji,
}) => {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="5 城天气 & 富士山能见度监测"
      subtitle="三模型每日自动检测（JMA + ECMWF + GFS），附 fuji-san.info 与实时监控"
      footer={
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || fujiLoading}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCD6C8] bg-white py-2.5 text-[14px] font-medium text-[#1A1916] active:bg-[#F6F4EE] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading || fujiLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading || fujiLoading ? '正在刷新天气与富士山监测…' : '立即刷新 5 城天气 & 富士山指数'}
        </button>
      }
    >
      <div className="space-y-3">
        <FujiForecastCard
          forecast={fujiForecast}
          loading={fujiLoading}
          onRefresh={onRefreshFuji}
          defaultDate="2026-12-30"
          compact
        />
        {CITY_ORDER.map((id) => {
          const cfg = WEATHER_CITIES[id];
          const data = weather[id];
          const current = data ? weatherCodeLabel(data.currentCode) : null;
          const isFocus = highlightCity === id;

          return (
            <div
              key={id}
              className={`rounded-xl border p-3.5 ${
                isFocus
                  ? 'border-[#264673]/40 bg-[#264673]/[0.03]'
                  : 'border-[#E5E0D5] bg-[#FAF9F5]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold text-[#1A1916]">{cfg.name}</span>
                    <span className="text-[12px] text-[#5E5A51]">{cfg.jpName}</span>
                    {isFocus && (
                      <span className="rounded bg-[#264673] px-1.5 py-0.5 text-[10px] text-white">
                        当日目的地
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {data ? (
                    <span className="tnum text-[15px] font-semibold text-[#1A1916]">
                      {current?.label} {data.currentTempC}°C
                    </span>
                  ) : (
                    <span className="text-[12px] text-[#5E5A51]">加载中…</span>
                  )}
                  <a
                    href={cfg.jmaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[12px] text-[#264673] underline-offset-2 hover:underline"
                  >
                    JMA
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {data && data.daily.length > 0 && (
                <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1">
                  {data.daily.slice(0, 10).map((d) => {
                    const info = weatherCodeLabel(d.code);
                    const md = d.date.slice(5).replace('-', '/');
                    return (
                      <div
                        key={d.date}
                        className="flex min-w-[64px] shrink-0 flex-col items-center rounded-lg border border-[#E5E0D5] bg-white px-2 py-1.5 text-center"
                      >
                        <span className="tnum text-[11px] text-[#5E5A51]">{md}</span>
                        <span className="mt-0.5 text-[12px] font-medium text-[#1A1916]">
                          {info.badge}
                        </span>
                        <span className="tnum mt-0.5 text-[11px] text-[#1A1916]">
                          {d.minC}°/{d.maxC}°
                        </span>
                        {d.precipProb > 0 && (
                          <span className="tnum text-[10px] text-[#264673]">{d.precipProb}%</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </BottomSheet>
  );
};
