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
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  useEffect(() => {
    if (!unlocked) return;
    setWeatherLoading(true);
    fetchAllCitiesWeather(false)
      .then((res) => setWeather(res))
      .finally(() => setWeatherLoading(false));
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

  const handleRefreshWeather = () => {
    setWeatherLoading(true);
    fetchAllCitiesWeather(true)
      .then((res) => setWeather(res))
      .finally(() => setWeatherLoading(false));
  };

  const navItems: Array<{ id: MainTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'days', label: '行程', icon: <CalendarDays className="h-[19px] w-[19px]" /> },
    { id: 'food', label: '吃喝', icon: <UtensilsCrossed className="h-[19px] w-[19px]" /> },
    {
      id: 'tasks',
      label: '待办',
      icon: <CheckSquare className="h-[19px] w-[19px]" />,
      badge: openConflictsCount,
    },
    { id: 'budget', label: '记账', icon: <Wallet className="h-[19px] w-[19px]" /> },
    { id: 'info', label: '总览', icon: <Compass className="h-[19px] w-[19px]" /> },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F6F4EE] pb-20 text-[#1A1916]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FFFFFF]/95 backdrop-blur pt-safe ui-no-select">
        <div className="mx-auto flex h-[52px] max-w-[540px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTraveler(traveler === '东东' ? '知怡' : '东东')}
              title="点击切换当前操作身份"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[12.5px] font-semibold text-[#1A1916] active:bg-[#EFECE4]"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  traveler === '东东' ? 'bg-[#264673]' : 'bg-[#B23226]'
                }`}
              />
              {traveler}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[14.5px] font-semibold leading-tight text-[#1A1916]">
                {meta.tripSubtitle || '行程助手'}
              </h1>
              <div className="flex items-center gap-1 text-[10.5px] text-[#5E5A51]">
                {syncState === 'offline' ? (
                  <>
                    <WifiOff className="h-3 w-3 text-[#A65E09]" />
                    <span>离线缓存{pendingCount > 0 ? ` (${pendingCount}条待同步)` : ''}</span>
                  </>
                ) : syncState === 'synced' ? (
                  <>
                    <Wifi className="h-3 w-3 text-[#266041]" />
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
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[12.5px] font-medium transition ${
              editMode
                ? 'border-[#264673] bg-[#264673] text-white'
                : 'border-[#DCD6C8] bg-[#FAF9F5] text-[#1A1916]'
            }`}
          >
            {editMode ? <Edit3 className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {editMode ? '编辑中' : '查看'}
          </button>
        </div>

        {/* Active Edit Mode Ribbon */}
        {editMode && (
          <div className="border-t border-[#264673]/20 bg-[#264673] px-4 py-1.5 text-white">
            <div className="mx-auto flex max-w-[540px] items-center justify-between text-[12px]">
              <span>编辑模式已开启 · 点卡片可修改、排序或删除</span>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="rounded-md bg-white/18 px-2 py-0.5 font-medium"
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
          />
        )}
        {tab === 'food' && (
          <FoodView
            onJumpToDay={(d) => {
              setSelectedDay(d);
              setTab('days');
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
        <div className="pointer-events-none fixed right-0 bottom-[74px] left-0 z-40 flex justify-center px-4">
          <div
            className={`rounded-xl px-3.5 py-2 text-[13px] font-medium text-white shadow-lg ${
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
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E5E0D5] bg-[#FFFFFF]/95 backdrop-blur pb-safe ui-no-select"
        aria-label="主导航"
      >
        <div className="mx-auto grid max-w-[540px] grid-cols-5">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 transition ${
                  active ? 'text-[#264673]' : 'text-[#6E695F]'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="tnum absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B23226] px-1 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>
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
