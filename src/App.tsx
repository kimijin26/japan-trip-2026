import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Compass,
  Edit3,
  Eye,
  UtensilsCrossed,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { InstallAppBanner, InstallAppSheet } from './components/InstallAppGuide';
import { LockScreen } from './components/LockScreen';
import { TaxiCardModal, type TaxiCardTarget } from './components/TaxiCardModal';
import { WeatherDrawer } from './components/WeatherDrawer';
import {
  fetchAllScenicForecasts,
  fetchScenicForecast,
  loadCachedScenicForecasts,
  needsAnyDailyScenicRefresh,
  type ScenicForecastMap,
  type ScenicSpotId,
} from './lib/scenicWeather';
import { TripProvider, useTrip } from './lib/tripStore';
import { fetchAllCitiesWeather, loadCachedWeather, type CityWeatherData } from './lib/weather';
import type { ConflictPayload, TripRecord, WeatherCityId } from './types/trip';
import { BudgetView } from './views/BudgetView';
import { DaysView } from './views/DaysView';
import { FoodView } from './views/FoodView';
import { InfoView } from './views/InfoView';
import { TasksView } from './views/TasksView';

type MainTab = 'days' | 'food' | 'tasks' | 'budget' | 'info';

const MainShell: React.FC = () => {
  const {
    unlocked,
    authLoading,
    traveler,
    setTraveler,
    editMode,
    setEditMode,
    syncState,
    pendingCount,
    activeRecords,
    meta,
    toast,
  } = useTrip();

  const [tab, setTab] = useState<MainTab>('days');
  const [selectedDay, setSelectedDay] = useState(1);
  const [taxiTarget, setTaxiTarget] = useState<TaxiCardTarget | null>(null);
  const [weather, setWeather] = useState<Partial<Record<WeatherCityId, CityWeatherData>>>(() =>
    loadCachedWeather()
  );
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherDrawerCity, setWeatherDrawerCity] = useState<WeatherCityId | null>(null);
  const [scenicForecasts, setScenicForecasts] = useState<ScenicForecastMap>(() =>
    loadCachedScenicForecasts()
  );
  const [scenicLoading, setScenicLoading] = useState<Partial<Record<ScenicSpotId, boolean>>>({});
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  const anyScenicLoading = Object.values(scenicLoading).some(Boolean);

  useEffect(() => {
    if (!unlocked) return;
    setWeatherLoading(true);
    fetchAllCitiesWeather(false)
      .then((res) => setWeather(res))
      .finally(() => setWeatherLoading(false));

    setScenicLoading({ fuji: true, tokyoView: true, toya: true, hakodate: true });
    fetchAllScenicForecasts(false)
      .then((res) => {
        if (Object.keys(res).length > 0) {
          setScenicForecasts((prev) => ({ ...prev, ...res }));
        }
      })
      .finally(() => setScenicLoading({}));

    // Daily auto-refresh when reopening the installed app on a new JST day
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const latest = loadCachedScenicForecasts();
        if (needsAnyDailyScenicRefresh(latest)) {
          setScenicLoading({ fuji: true, tokyoView: true, toya: true, hakodate: true });
          fetchAllScenicForecasts(false)
            .then((res) => {
              if (Object.keys(res).length > 0) {
                setScenicForecasts((prev) => ({ ...prev, ...res }));
              }
            })
            .finally(() => setScenicLoading({}));
        }
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [unlocked]);

  const openConflictsCount = useMemo(() => {
    return (activeRecords.filter((r) => r.kind === 'conflict') as TripRecord<ConflictPayload>[]).filter(
      (c) => !c.payload.resolved
    ).length;
  }, [activeRecords]);

  if (authLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F4EE] text-[14px] text-[#5E5A51]">
        正在加载行程…
      </div>
    );
  }

  if (!unlocked) {
    return <LockScreen />;
  }

  const handleRefreshScenic = (spotId: ScenicSpotId) => {
    setScenicLoading((prev) => ({ ...prev, [spotId]: true }));
    fetchScenicForecast(spotId, true)
      .then((res) => {
        if (res) setScenicForecasts((prev) => ({ ...prev, [spotId]: res }));
      })
      .finally(() => setScenicLoading((prev) => ({ ...prev, [spotId]: false })));
  };

  const handleRefreshWeather = () => {
    setWeatherLoading(true);
    fetchAllCitiesWeather(true)
      .then((res) => setWeather(res))
      .finally(() => setWeatherLoading(false));
    setScenicLoading({ fuji: true, tokyoView: true, toya: true, hakodate: true });
    fetchAllScenicForecasts(true)
      .then((res) => {
        if (Object.keys(res).length > 0) {
          setScenicForecasts((prev) => ({ ...prev, ...res }));
        }
      })
      .finally(() => setScenicLoading({}));
  };

  const navItems: Array<{ id: MainTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'days', label: '行程', icon: <CalendarDays className="h-[19px] w-[19px]" aria-hidden="true" /> },
    { id: 'food', label: '吃喝', icon: <UtensilsCrossed className="h-[19px] w-[19px]" aria-hidden="true" /> },
    {
      id: 'tasks',
      label: '待办',
      icon: <CheckSquare className="h-[19px] w-[19px]" aria-hidden="true" />,
      badge: openConflictsCount,
    },
    { id: 'budget', label: '记账', icon: <Wallet className="h-[19px] w-[19px]" aria-hidden="true" /> },
    { id: 'info', label: '总览', icon: <Compass className="h-[19px] w-[19px]" aria-hidden="true" /> },
  ];

  const handleSelectTab = (nextTab: MainTab) => {
    if (nextTab === tab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setTab(nextTab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F6F4EE] pb-24 text-[#1A1916]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FFFFFF]/95 backdrop-blur-md pt-safe ui-no-select">
        <div className="mx-auto flex h-[54px] max-w-[540px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTraveler(traveler === '东东' ? '知怡' : '东东')}
              title="点击切换当前操作身份"
              aria-label={`当前身份：${traveler}，点击切换`}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1 text-[12.5px] font-semibold text-[#1A1916] transition-colors active:bg-[#EFECE4]"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  traveler === '东东' ? 'bg-[#264673]' : 'bg-[#B23226]'
                }`}
                aria-hidden="true"
              />
              {traveler}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[#1A1916]">
                {meta.tripSubtitle || '行程助手'}
              </h1>
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#5E5A51]">
                {syncState === 'offline' ? (
                  <>
                    <WifiOff className="h-3 w-3 text-[#A65E09]" aria-hidden="true" />
                    <span>离线缓存{pendingCount > 0 ? ` (${pendingCount}条待同步)` : ''}</span>
                  </>
                ) : syncState === 'synced' ? (
                  <>
                    <Wifi className="h-3 w-3 text-[#266041]" aria-hidden="true" />
                    <span>云端实时同步</span>
                  </>
                ) : syncState === 'local' ? (
                  <span>本地预览模式</span>
                ) : (
                  <span>同步中…</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditMode(!editMode)}
            aria-pressed={editMode}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              editMode
                ? 'border-[#264673] bg-[#264673] text-white'
                : 'border-[#DCD6C8] bg-[#FAF9F5] text-[#1A1916] active:bg-[#EFECE4]'
            }`}
          >
            {editMode ? <Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
            {editMode ? '编辑中' : '编辑'}
          </button>
        </div>

        {/* Active Edit Mode Ribbon */}
        {editMode && (
          <div className="border-t border-[#264673]/20 bg-[#264673] px-4 py-2 text-white">
            <div className="mx-auto flex max-w-[540px] items-center justify-between gap-2 text-[12px]">
              <span>编辑模式已开启 · 点卡片即可修改、排序或删除</span>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="min-h-[28px] shrink-0 rounded-full bg-white/18 px-3 py-0.5 font-medium active:bg-white/25"
              >
                完成
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <main className="mx-auto max-w-[540px] px-4 pt-3 pb-6">
        <InstallAppBanner onOpenGuide={() => setInstallGuideOpen(true)} />
        {tab === 'days' && (
          <DaysView
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            weather={weather}
            onOpenWeather={(c) => setWeatherDrawerCity(c)}
            onOpenTaxi={setTaxiTarget}
            scenicForecasts={scenicForecasts}
            scenicLoading={scenicLoading}
            onRefreshScenic={handleRefreshScenic}
          />
        )}
        {tab === 'food' && (
          <FoodView
            onJumpToDay={(d) => {
              setSelectedDay(d);
              setTab('days');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenTaxi={setTaxiTarget}
          />
        )}
        {tab === 'tasks' && <TasksView />}
        {tab === 'budget' && <BudgetView />}
        {tab === 'info' && (
          <InfoView
            onOpenTaxi={setTaxiTarget}
            onOpenInstallGuide={() => setInstallGuideOpen(true)}
          />
        )}
      </main>

      {/* Non-intrusive Toast */}
      {toast && (
        <div
          className="pointer-events-none fixed right-0 bottom-[78px] left-0 z-40 flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <div
            className={`animate-toast rounded-full px-4 py-2 text-[13px] font-medium text-white shadow-[0_6px_20px_rgba(26,25,22,0.22)] ${
              toast.tone === 'success'
                ? 'bg-[#266041]'
                : toast.tone === 'warn'
                  ? 'bg-[#A65E09]'
                  : 'bg-[#1A1916]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* 5-Tab Sticky Bottom Navigation */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E5E0D5] bg-[#FFFFFF]/95 backdrop-blur-md pb-safe ui-no-select"
        aria-label="主导航"
      >
        <div className="mx-auto grid max-w-[540px] grid-cols-5 px-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 py-1.5 transition-colors ${
                  active ? 'text-[#264673]' : 'text-[#5E5A51]'
                }`}
              >
                <div
                  className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[#264673]/12' : 'bg-transparent'
                  }`}
                >
                  {item.icon}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="tnum absolute -top-1 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B23226] px-1 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <InstallAppSheet open={installGuideOpen} onClose={() => setInstallGuideOpen(false)} />
      <TaxiCardModal target={taxiTarget} onClose={() => setTaxiTarget(null)} />
      <WeatherDrawer
        open={Boolean(weatherDrawerCity)}
        onClose={() => setWeatherDrawerCity(null)}
        weather={weather}
        loading={weatherLoading}
        onRefresh={handleRefreshWeather}
        highlightCity={weatherDrawerCity || undefined}
        scenicForecasts={scenicForecasts}
        scenicLoading={scenicLoading}
        anyScenicLoading={anyScenicLoading}
        onRefreshScenic={handleRefreshScenic}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <TripProvider>
    <MainShell />
  </TripProvider>
);

export default App;
