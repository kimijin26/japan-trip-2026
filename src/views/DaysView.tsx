import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CarTaxiFront,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudSnow,
  Copy,
  Edit3,
  MapPin,
  Navigation,
  Plus,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { ScenicForecastCard } from '../components/ScenicForecastCard';
import { StatusBadge } from '../components/StatusBadge';
import type { TaxiCardTarget } from '../components/TaxiCardModal';
import type { ScenicForecastMap, ScenicSpotId } from '../lib/scenicWeather';
import {
  annotateJpyText,
  buildDirectionsUrl,
  buildMapsUrl,
  copyToClipboard,
  formatRelativeTime,
  generateId,
} from '../lib/maps';
import { useTrip } from '../lib/tripStore';
import { WEATHER_CITIES, weatherCodeLabel, type CityWeatherData } from '../lib/weather';
import {
  FALLBACK_DAYS,
  type LegCategory,
  type LegPayload,
  type LegStatus,
  type RestaurantPayload,
  type StayPayload,
  type TripRecord,
  type WeatherCityId,
} from '../types/trip';

interface DaysViewProps {
  selectedDay: number;
  onSelectDay: (day: number) => void;
  weather: Partial<Record<WeatherCityId, CityWeatherData>>;
  onOpenWeather: (city: WeatherCityId) => void;
  onOpenTaxi: (target: TaxiCardTarget) => void;
  scenicForecasts: ScenicForecastMap;
  scenicLoading: Partial<Record<ScenicSpotId, boolean>>;
  onRefreshScenic: (spotId: ScenicSpotId) => void;
}

const CATEGORY_LABELS: Record<LegCategory, string> = {
  transport: '交通',
  sight: '景点',
  food: '餐饮',
  hotel: '住宿',
  shop: '购物',
  activity: '体验',
};

const EMPTY_LEG: LegPayload = {
  time: '12:00',
  title: '',
  jpName: '',
  romaji: '',
  jpAddress: '',
  mapsQuery: '',
  originMapsQuery: '',
  transitSteps: [],
  category: 'sight',
  status: 'planned',
  duration: '',
  detail: '',
  alert: '',
  priceText: '',
  recommended: '',
  orderTip: '',
};

function splitDishes(recommended?: string): string[] {
  if (!recommended) return [];
  return recommended
    .split(/[、,，｜|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const STATUS_DOT_CLASS: Record<LegStatus, string> = {
  booked: 'bg-[#266041] ring-[#266041]/20',
  planned: 'bg-[#264673] ring-[#264673]/20',
  tbd: 'bg-[#B23226] ring-[#B23226]/20',
  done: 'bg-[#266041] ring-[#266041]/15',
  skipped: 'bg-[#A39D91] ring-[#A39D91]/20',
};

export const DaysView: React.FC<DaysViewProps> = ({
  selectedDay,
  onSelectDay,
  weather,
  onOpenWeather,
  onOpenTaxi,
  scenicForecasts,
  scenicLoading,
  onRefreshScenic,
}) => {
  const { activeRecords, meta, editMode, upsertRecord, softDeleteRecord, reorderSubset, showToast } =
    useTrip();

  const tripDays = meta.days && meta.days.length > 0 ? meta.days : FALLBACK_DAYS;

  const [editingLeg, setEditingLeg] = useState<{
    id: string | null;
    dayNum: number;
    sortOrder: number;
    form: LegPayload;
  } | null>(null);
  const [expandedTransit, setExpandedTransit] = useState<Record<string, boolean>>({});
  const [expandedBackups, setExpandedBackups] = useState<Record<string, boolean>>({});
  const [day8ScenicSpot, setDay8ScenicSpot] = useState<ScenicSpotId>('hakodate');
  const dayBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = dayBtnRefs.current[selectedDay];
    if (el) {
      el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedDay]);

  const dayMeta = tripDays.find((d) => d.day === selectedDay) || tripDays[0];
  const dayIndex = tripDays.findIndex((d) => d.day === dayMeta.day);

  const allLegs = useMemo(
    () => activeRecords.filter((r) => r.kind === 'leg') as TripRecord<LegPayload>[],
    [activeRecords]
  );

  const restaurants = useMemo(
    () => activeRecords.filter((r) => r.kind === 'restaurant') as TripRecord<RestaurantPayload>[],
    [activeRecords]
  );

  const restById = useMemo(() => {
    const map = new Map<string, TripRecord<RestaurantPayload>>();
    for (const r of restaurants) map.set(r.id, r);
    return map;
  }, [restaurants]);

  const handleChooseBackup = async (
    legRec: TripRecord<LegPayload>,
    chosen: TripRecord<RestaurantPayload>
  ) => {
    const rp = chosen.payload;
    const prev = legRec.payload;
    const shortName = rp.name.split('（')[0].trim();

    if (prev.category !== 'food') {
      await upsertRecord<LegPayload>({
        id: generateId(`leg-d${legRec.day_num || selectedDay}`),
        kind: 'leg',
        day_num: legRec.day_num || selectedDay,
        sort_order: legRec.sort_order + 1,
        payload: {
          time: prev.time,
          title: `顺路餐饮：${shortName}`,
          jpName: rp.jpName,
          romaji: rp.romaji || undefined,
          jpAddress: rp.jpAddress || undefined,
          mapsQuery: rp.mapsQuery,
          category: 'food',
          status: rp.status === '已订' ? 'booked' : 'planned',
          detail: [rp.hours ? `营业：${rp.hours}` : '', rp.note || ''].filter(Boolean).join(' · ') || `${rp.area} 备选餐厅`,
          priceText: rp.priceText,
          recommended: rp.recommended,
          orderTip: rp.orderTip,
        },
      });
      setExpandedBackups((p) => ({ ...p, [legRec.id]: false }));
      showToast(`已将「${shortName}」加入当天行程（双人已同步）`, 'success');
      return;
    }

    const colonMatch = prev.title.match(/^([^：:]+[：:])/);
    const parenMatch = prev.title.match(/^([^（(→]+)[（(]/);
    const nextTitle = colonMatch
      ? `${colonMatch[1]}${shortName}`
      : parenMatch
        ? `${parenMatch[1].trim()}：${shortName}`
        : `餐饮：${shortName}`;
    await upsertRecord<LegPayload>({
      id: legRec.id,
      kind: 'leg',
      day_num: legRec.day_num,
      sort_order: legRec.sort_order,
      payload: {
        ...prev,
        title: nextTitle,
        jpName: rp.jpName,
        romaji: rp.romaji || undefined,
        jpAddress: rp.jpAddress || undefined,
        mapsQuery: rp.mapsQuery,
        priceText: rp.priceText,
        recommended: rp.recommended,
        orderTip: rp.orderTip,
        status: rp.status === '已订' ? 'booked' : 'planned',
      },
    });
    setExpandedBackups((p) => ({ ...p, [legRec.id]: false }));
    showToast(`已将「${shortName}」定为本项安排（双人已同步）`, 'success');
  };

  const findMatchedRestaurant = (leg: LegPayload): RestaurantPayload | undefined => {
    if (leg.category !== 'food') return undefined;
    const jp = (leg.jpName || '').trim();
    const mq = (leg.mapsQuery || '').trim();
    if (!jp && !mq) return undefined;
    const found = restaurants.find((r) => {
      const rp = r.payload;
      if (jp && rp.jpName && (rp.jpName === jp || jp.includes(rp.jpName) || rp.jpName.includes(jp))) {
        return true;
      }
      if (mq && rp.mapsQuery && rp.mapsQuery === mq) return true;
      return false;
    });
    return found?.payload;
  };

  const dayLegs = useMemo(
    () =>
      allLegs
        .filter((r) => r.day_num === selectedDay)
        .sort((a, b) => a.sort_order - b.sort_order),
    [allLegs, selectedDay]
  );

  const dayTbdCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const r of allLegs) {
      if (r.day_num && r.payload.status === 'tbd') {
        counts[r.day_num] = (counts[r.day_num] || 0) + 1;
      }
    }
    return counts;
  }, [allLegs]);

  const stayRecord = useMemo(() => {
    if (!dayMeta.stayId) return undefined;
    return activeRecords.find(
      (r) => r.kind === 'stay' && r.id === dayMeta.stayId
    ) as TripRecord<StayPayload> | undefined;
  }, [activeRecords, dayMeta.stayId]);

  const cityWeather = weather[dayMeta.weatherCity];
  const dateForecast = cityWeather?.daily.find((d) => d.date === dayMeta.date);
  const weatherLabel = dateForecast
    ? `${weatherCodeLabel(dateForecast.code).label} ${dateForecast.minC}°~${dateForecast.maxC}°C`
    : cityWeather
      ? `${weatherCodeLabel(cityWeather.currentCode).label} ${cityWeather.currentTempC}°C`
      : '查看天气';

  const handleCopy = async (text: string, label = '已复制日文地址') => {
    const ok = await copyToClipboard(text);
    showToast(ok ? label : '复制失败', ok ? 'success' : 'warn');
  };

  const openAddLeg = () => {
    const maxSort = dayLegs.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
    setEditingLeg({
      id: null,
      dayNum: selectedDay,
      sortOrder: maxSort + 10,
      form: { ...EMPTY_LEG },
    });
  };

  const openEditLeg = (rec: TripRecord<LegPayload>) => {
    setEditingLeg({
      id: rec.id,
      dayNum: rec.day_num || selectedDay,
      sortOrder: rec.sort_order,
      form: { ...EMPTY_LEG, ...rec.payload },
    });
  };

  const handleSaveLeg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLeg || !editingLeg.form.title.trim()) return;
    const f = editingLeg.form;
    const computedQuery =
      f.mapsQuery?.trim() ||
      [f.jpName?.trim(), f.jpAddress?.trim()].filter(Boolean).join(' ') ||
      '';

    await upsertRecord<LegPayload>({
      id: editingLeg.id || generateId(`leg-d${editingLeg.dayNum}`),
      kind: 'leg',
      day_num: editingLeg.dayNum,
      sort_order: editingLeg.sortOrder,
      payload: {
        time: f.time.trim() || '待定',
        title: f.title.trim(),
        jpName: f.jpName?.trim() || undefined,
        romaji: f.romaji?.trim() || undefined,
        jpAddress: f.jpAddress?.trim() || undefined,
        mapsQuery: computedQuery || undefined,
        originMapsQuery: f.originMapsQuery?.trim() || undefined,
        transitSteps: (f.transitSteps || []).map((s) => s.trim()).filter(Boolean),
        category: f.category,
        status: f.status,
        duration: f.duration?.trim() || undefined,
        detail: f.detail.trim(),
        alert: f.alert?.trim() || undefined,
        priceText: f.priceText?.trim() || undefined,
        recommended: f.recommended?.trim() || undefined,
        orderTip: f.orderTip?.trim() || undefined,
        backupIds: f.backupIds?.length ? f.backupIds : undefined,
      },
    });
    showToast(editingLeg.id ? '已保存行程修改' : '已添加新行程', 'success');
    setEditingLeg(null);
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= dayLegs.length) return;
    const ids = dayLegs.map((r) => r.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    await reorderSubset(ids);
  };

  const handleQuickDoneToggle = async (rec: TripRecord<LegPayload>) => {
    const nextStatus: LegStatus = rec.payload.status === 'done' ? 'planned' : 'done';
    await upsertRecord<LegPayload>({
      id: rec.id,
      kind: 'leg',
      day_num: rec.day_num,
      sort_order: rec.sort_order,
      payload: { ...rec.payload, status: nextStatus },
    });
  };

  return (
    <div className="space-y-4">
      {/* Horizontal 10-Day Switcher */}
      <div className="sticky top-[54px] z-20 -mx-4 border-b border-[#E5E0D5] bg-[#F6F4EE]/95 px-4 py-2 backdrop-blur-md">
        <div className="no-scrollbar flex gap-2 overflow-x-auto py-0.5">
          {tripDays.map((d) => {
            const active = d.day === selectedDay;
            const tbdCount = dayTbdCounts[d.day] || 0;
            return (
              <button
                key={d.day}
                ref={(el) => {
                  dayBtnRefs.current[d.day] = el;
                }}
                type="button"
                onClick={() => onSelectDay(d.day)}
                aria-current={active ? 'date' : undefined}
                className={`relative flex min-h-[46px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-xl border px-3 py-1.5 transition-colors ${
                  active
                    ? 'border-[#264673] bg-[#264673] text-white shadow-[0_3px_10px_rgba(38,70,115,0.22)]'
                    : 'border-[#E5E0D5] bg-white text-[#1A1916] active:bg-[#EFECE4]'
                }`}
              >
                <span className="tnum text-[10.5px] font-medium opacity-80">D{d.day}</span>
                <span className="tnum text-[13px] font-semibold leading-tight">{d.shortDate}</span>
                {tbdCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border-2 border-[#F6F4EE] ${
                      active ? 'bg-[#F5C16C]' : 'bg-[#B23226]'
                    }`}
                    title={`${tbdCount} 项待定`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Day Header Card + Live Weather + Tonight's Stay */}
      <section className="rounded-2xl border border-[#E5E0D5] bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#5E5A51]">
              <span className="tnum font-semibold text-[#264673]">
                Day {dayMeta.day} · {dayMeta.shortDate} {dayMeta.weekday}
              </span>
              <span>{dayMeta.area}</span>
            </div>
            <h2 className="mt-1 text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#1A1916]">
              {dayMeta.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onOpenWeather(dayMeta.weatherCity)}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1.5 text-left transition-colors active:bg-[#EFECE4]"
          >
            <CloudSnow className="h-4 w-4 text-[#264673]" aria-hidden="true" />
            <div>
              <div className="text-[11px] leading-none text-[#5E5A51]">
                {WEATHER_CITIES[dayMeta.weatherCity].name}
              </div>
              <div className="tnum mt-1 text-[12px] font-medium leading-none text-[#1A1916]">
                {weatherLabel}
              </div>
            </div>
          </button>
        </div>

        {stayRecord && dayMeta.day < 10 && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#5E5A51]">当晚住宿</span>
                <StatusBadge status={stayRecord.payload.status} />
              </div>
              <p className="mt-0.5 truncate text-[13.5px] font-medium text-[#1A1916]">
                {stayRecord.payload.name}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onOpenTaxi({
                    cnName: stayRecord.payload.name,
                    jpName: stayRecord.payload.jpName,
                    romaji: stayRecord.payload.romaji,
                    jpAddress: stayRecord.payload.jpAddress,
                    mapsQuery: stayRecord.payload.mapsQuery,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCD6C8] bg-white px-2.5 py-1 text-[12px] font-medium text-[#1A1916] active:bg-[#EFECE4]"
              >
                <CarTaxiFront className="h-3.5 w-3.5 text-[#264673]" aria-hidden="true" />
                打车卡
              </button>
              <a
                href={buildMapsUrl(stayRecord.payload.mapsQuery, stayRecord.payload.jpName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#264673] px-2.5 py-1 text-[12px] font-medium text-white active:opacity-90"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                导航
              </a>
            </div>
          </div>
        )}

        {dayMeta.summaryAlert && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#B23226]/25 bg-[#B23226]/[0.05] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#8F261C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B23226]" aria-hidden="true" />
            <span>{dayMeta.summaryAlert}</span>
          </div>
        )}

        {/* Quick Prev / Next Day Controls */}
        <div className="mt-3 flex items-center justify-between border-t border-[#F0EDE6] pt-2.5 text-[12px]">
          <button
            type="button"
            disabled={dayIndex <= 0}
            onClick={() => dayIndex > 0 && onSelectDay(tripDays[dayIndex - 1].day)}
            className="inline-flex min-h-[34px] items-center gap-0.5 rounded-lg px-2 text-[#264673] font-medium disabled:opacity-35 active:bg-[#F6F4EE]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            上一天
          </button>
          <span className="tnum text-[11.5px] text-[#5E5A51]">
            当日 {dayLegs.length} 项安排 · {dayIndex + 1}/{tripDays.length}
          </span>
          <button
            type="button"
            disabled={dayIndex >= tripDays.length - 1}
            onClick={() => dayIndex < tripDays.length - 1 && onSelectDay(tripDays[dayIndex + 1].day)}
            className="inline-flex min-h-[34px] items-center gap-0.5 rounded-lg px-2 text-[#264673] font-medium disabled:opacity-35 active:bg-[#F6F4EE]"
          >
            下一天
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Weather-Sensitive Scenic Visibility Monitors on Key Days */}
      {(selectedDay === 1 || selectedDay === 2) && (
        <ScenicForecastCard
          spotId="fuji"
          forecast={scenicForecasts.fuji}
          loading={Boolean(scenicLoading.fuji)}
          onRefresh={() => onRefreshScenic('fuji')}
          defaultDate="2026-12-30"
        />
      )}
      {selectedDay === 4 && (
        <ScenicForecastCard
          spotId="tokyoView"
          forecast={scenicForecasts.tokyoView}
          loading={Boolean(scenicLoading.tokyoView)}
          onRefresh={() => onRefreshScenic('tokyoView')}
          defaultDate="2027-01-01"
        />
      )}
      {selectedDay === 7 && (
        <ScenicForecastCard
          spotId="toya"
          forecast={scenicForecasts.toya}
          loading={Boolean(scenicLoading.toya)}
          onRefresh={() => onRefreshScenic('toya')}
          defaultDate="2027-01-04"
        />
      )}
      {selectedDay === 8 && (
        <ScenicForecastCard
          spotId={day8ScenicSpot}
          forecast={scenicForecasts[day8ScenicSpot]}
          loading={Boolean(scenicLoading[day8ScenicSpot])}
          onRefresh={() => onRefreshScenic(day8ScenicSpot)}
          defaultDate="2027-01-05"
          switcher={{
            activeId: day8ScenicSpot,
            onChange: setDay8ScenicSpot,
            options: [
              { id: 'hakodate', label: '傍晚：函馆山夜景 & 缆车' },
              { id: 'toya', label: '清晨：洞爷温莎雪景' },
            ],
          }}
        />
      )}
      {selectedDay === 9 && (
        <ScenicForecastCard
          spotId="hakodate"
          forecast={scenicForecasts.hakodate}
          loading={Boolean(scenicLoading.hakodate)}
          onRefresh={() => onRefreshScenic('hakodate')}
          defaultDate="2027-01-06"
        />
      )}

      {/* Timeline Legs */}
      <div className="space-y-3">
        {dayLegs.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#D6D0C2] bg-white/70 p-6 text-center text-[13px] text-[#5E5A51]">
            这一天还没有安排行程。打开右上角「编辑」可随时添加。
          </div>
        )}

        {dayLegs.map((rec, index) => {
          const leg = rec.payload;
          const isDone = leg.status === 'done';
          const isSkipped = leg.status === 'skipped';
          const isLast = index === dayLegs.length - 1;
          const hasLocation = Boolean(leg.mapsQuery || leg.jpAddress);
          const originQuery =
            leg.originMapsQuery ||
            (index > 0
              ? dayLegs[index - 1].payload.mapsQuery || dayLegs[index - 1].payload.jpAddress
              : undefined);
          const destQuery =
            leg.mapsQuery || [leg.jpName, leg.jpAddress].filter(Boolean).join(' ');
          const hasDirections = Boolean(originQuery && destQuery && originQuery !== destQuery);

          const matchedRest = findMatchedRestaurant(leg);
          const dishes = splitDishes(leg.recommended || matchedRest?.recommended);
          const orderTip = leg.orderTip || matchedRest?.orderTip;

          const transitCount = leg.transitSteps?.length || 0;
          const transitExpanded =
            transitCount <= 1 ? true : Boolean(expandedTransit[rec.id]);

          const backupRests = (leg.backupIds || [])
            .map((bid) => restById.get(bid))
            .filter((x): x is TripRecord<RestaurantPayload> => Boolean(x));
          const backupsExpanded = Boolean(expandedBackups[rec.id]);
          const backupPreviewNames = backupRests
            .slice(0, 3)
            .map((b) => b.payload.name.split('（')[0].trim())
            .join(' · ');

          return (
            <div key={rec.id} className="relative flex items-stretch gap-2.5">
              {/* Left Timeline Spine */}
              <div className="flex w-[46px] shrink-0 flex-col items-center pt-3.5">
                <div className="tnum text-[13.5px] font-bold leading-none text-[#264673]">
                  {leg.time}
                </div>
                <div
                  className={`mt-2 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ring-4 ${
                    STATUS_DOT_CLASS[leg.status]
                  }`}
                  aria-hidden="true"
                >
                  {isDone && <Check className="h-2.5 w-2.5 text-white" />}
                </div>
                {!isLast && (
                  <div
                    className="mt-1.5 w-[1.5px] flex-1 rounded-full bg-[#DDD6C7]"
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Main Card */}
              <article
                onClick={() => {
                  if (editMode) openEditLeg(rec);
                }}
                className={`min-w-0 flex-1 rounded-2xl border bg-white p-3.5 transition-colors ${
                  editMode ? 'cursor-pointer border-[#264673]/40 active:bg-[#FAF9F5]' : 'border-[#E5E0D5]'
                } ${isDone || isSkipped ? 'opacity-72' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-1.5">
                      <span className="rounded-md bg-[#EFECE4] px-1.5 py-0.5 text-[10.5px] font-medium text-[#5E5A51]">
                        {CATEGORY_LABELS[leg.category]}
                      </span>
                      {leg.duration && (
                        <span className="tnum text-[11px] text-[#5E5A51]">约 {leg.duration.replace(/^约/, '')}</span>
                      )}
                    </div>
                    <h3
                      className={`text-[15.5px] font-semibold leading-snug text-[#1A1916] ${
                        isSkipped ? 'line-through' : ''
                      }`}
                    >
                      {leg.title}
                    </h3>
                  </div>
                  <StatusBadge status={leg.status} />
                </div>

                {leg.jpName && (
                  <p className="mt-1 text-[12px] text-[#5E5A51]">
                    {leg.jpName}
                    {leg.romaji ? ` · ${leg.romaji}` : ''}
                  </p>
                )}

                {leg.priceText && (
                  <div className="mt-2">
                    <span className="tnum inline-block rounded-lg bg-[#F6F4EE] px-2.5 py-1 text-[12px] font-semibold text-[#1A1916]">
                      {annotateJpyText(leg.priceText, meta.jpyRate)}
                    </span>
                  </div>
                )}

                {/* Signature Dish Highlight for Food Legs */}
                {(dishes.length > 0 || orderTip) && (
                  <div
                    className="mt-2.5 rounded-xl border border-[#E8DCC4] bg-[#FAF6EC] p-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1 text-[11.5px] font-semibold text-[#8A510A]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#A65E09]" aria-hidden="true" />
                      <span>必点推荐 · 什么好吃</span>
                    </div>
                    {dishes.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {dishes.map((dish) => (
                          <button
                            key={dish}
                            type="button"
                            onClick={() => handleCopy(dish, `已复制菜名「${dish}」`)}
                            className="rounded-full border border-[#E6D9BE] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#1A1916] active:bg-[#F3E9D2]"
                          >
                            {dish}
                          </button>
                        ))}
                      </div>
                    )}
                    {orderTip && (
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#574221]">
                        {annotateJpyText(orderTip, meta.jpyRate)}
                      </p>
                    )}
                  </div>
                )}

                {leg.detail && (
                  <p className="mt-2 text-[13px] leading-relaxed text-[#36332D]">
                    {annotateJpyText(leg.detail, meta.jpyRate)}
                  </p>
                )}

                {/* Inline Backup Restaurants Drawer (No need to switch to Food tab!) */}
                {backupRests.length > 0 && (
                  <div
                    className="mt-2.5 overflow-hidden rounded-xl border border-[#DFD8C8] bg-[#FAF9F5]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBackups((prev) => ({
                          ...prev,
                          [rec.id]: !backupsExpanded,
                        }))
                      }
                      aria-expanded={backupsExpanded}
                      className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors active:bg-[#EFECE4]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1A1916]">
                          <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[#A65E09]" aria-hidden="true" />
                          <span>
                            本项备选餐厅（{backupRests.length} 家）
                          </span>
                          {leg.status === 'tbd' && (
                            <span className="rounded bg-[#B23226]/12 px-1.5 py-px text-[10px] font-semibold text-[#B23226]">
                              点此挑一家
                            </span>
                          )}
                        </div>
                        {!backupsExpanded && (
                          <p className="mt-0.5 truncate text-[11.5px] text-[#5E5A51]">
                            {backupPreviewNames}
                            {backupRests.length > 3 ? ` 等 ${backupRests.length} 家` : ''}
                          </p>
                        )}
                      </div>
                      {backupsExpanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#5E5A51]" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#5E5A51]" aria-hidden="true" />
                      )}
                    </button>

                    {backupsExpanded && (
                      <div className="divide-y divide-[#EAE4D8] border-t border-[#EAE4D8]">
                        {backupRests.map((bRec) => {
                          const b = bRec.payload;
                          const bDishes = splitDishes(b.recommended);
                          const isCurrentChoice =
                            leg.category === 'food'
                              ? Boolean(
                                  leg.jpName &&
                                    b.jpName &&
                                    (leg.jpName === b.jpName || leg.jpName.includes(b.jpName))
                                )
                              : dayLegs.some(
                                  (dl) =>
                                    dl.id !== rec.id &&
                                    dl.payload.jpName &&
                                    b.jpName &&
                                    (dl.payload.jpName === b.jpName ||
                                      dl.payload.jpName.includes(b.jpName))
                                );
                          return (
                            <div key={bRec.id} className="space-y-1.5 px-3 py-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[13.5px] font-semibold leading-snug text-[#1A1916]">
                                      {b.name}
                                    </span>
                                    {isCurrentChoice && (
                                      <span className="rounded bg-[#266041]/12 px-1.5 py-px text-[10px] font-semibold text-[#266041]">
                                        {leg.category === 'food' ? '当前首选' : '已加进当天'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11.5px] text-[#5E5A51]">
                                    {b.area}
                                    {b.hours ? ` · ${b.hours}` : ''}
                                  </p>
                                </div>
                                <StatusBadge status={b.status} />
                              </div>

                              <div className="tnum text-[12px] font-semibold text-[#264673]">
                                {annotateJpyText(b.priceText, meta.jpyRate)}
                              </div>

                              {bDishes.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {bDishes.slice(0, 4).map((dish) => (
                                    <button
                                      key={dish}
                                      type="button"
                                      onClick={() => handleCopy(dish, `已复制菜名「${dish}」`)}
                                      className="rounded-full border border-[#E6D9BE] bg-[#FAF6EC] px-2 py-0.5 text-[11px] font-medium text-[#574221] active:bg-[#F3E9D2]"
                                    >
                                      {dish}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {b.orderTip && (
                                <p className="text-[11.5px] leading-relaxed text-[#5E5A51]">
                                  {annotateJpyText(b.orderTip, meta.jpyRate)}
                                </p>
                              )}

                              {b.jpAddress && (
                                <p className="text-[11px] text-[#7A7468]">{b.jpAddress}</p>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <a
                                  href={buildMapsUrl(b.mapsQuery, `${b.jpName} ${b.jpAddress}`)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#264673]/10 px-2.5 py-1 text-[11.5px] font-medium text-[#264673] active:bg-[#264673]/20"
                                >
                                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                  导航
                                </a>
                                {b.jpAddress && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenTaxi({
                                        cnName: b.name,
                                        jpName: b.jpName,
                                        romaji: b.romaji,
                                        jpAddress: b.jpAddress,
                                        mapsQuery: b.mapsQuery,
                                      })
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#DCD6C8] bg-white px-2.5 py-1 text-[11.5px] text-[#5E5A51] active:bg-[#EFECE4]"
                                  >
                                    <CarTaxiFront className="h-3.5 w-3.5" aria-hidden="true" />
                                    打车卡
                                  </button>
                                )}
                                {!isCurrentChoice && (
                                  <button
                                    type="button"
                                    onClick={() => handleChooseBackup(rec, bRec)}
                                    className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#266041] px-3 py-1 text-[11.5px] font-medium text-white active:opacity-90"
                                  >
                                    {leg.category === 'food' ? (
                                      <>
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                        定这家
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                        加进当天
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {transitCount > 0 && (
                  <div
                    className="mt-2.5 rounded-xl border border-[#264673]/18 bg-[#264673]/[0.04]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTransit((prev) => ({ ...prev, [rec.id]: !transitExpanded }))
                      }
                      aria-expanded={transitExpanded}
                      className="flex min-h-[38px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-semibold text-[#264673]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        手把手防迷路交通指引（{transitCount} 步）
                      </span>
                      {transitCount > 1 &&
                        (transitExpanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ))}
                    </button>
                    {transitExpanded && (
                      <ol className="space-y-2 border-t border-[#264673]/12 px-3 py-2.5 text-[12.5px] leading-relaxed text-[#25231F]">
                        {leg.transitSteps!.map((step, sIdx) => (
                          <li key={sIdx} className="flex items-start gap-2">
                            <span className="tnum mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#264673] text-[10px] font-bold text-white">
                              {sIdx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                {leg.alert && (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-[#A65E09]/25 bg-[#A65E09]/[0.06] px-2.5 py-2 text-[12px] leading-relaxed text-[#824906]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A65E09]" aria-hidden="true" />
                    <span>{annotateJpyText(leg.alert, meta.jpyRate)}</span>
                  </div>
                )}

                {leg.jpAddress && (
                  <p className="mt-2 text-[11.5px] text-[#6E695F]">{leg.jpAddress}</p>
                )}

                {/* Actions Row */}
                <div
                  className="mt-3 flex flex-wrap items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasDirections && (
                    <a
                      href={buildDirectionsUrl(originQuery!, destQuery)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#264673] px-3 py-1.5 text-[12px] font-medium text-white active:opacity-90"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      路线换乘
                    </a>
                  )}
                  {hasLocation && (
                    <a
                      href={buildMapsUrl(leg.mapsQuery, `${leg.jpName || ''} ${leg.jpAddress || ''}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#264673]/10 px-3 py-1.5 text-[12px] font-medium text-[#264673] active:bg-[#264673]/18"
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {hasDirections ? '终点定位' : 'Google Maps'}
                    </a>
                  )}
                  {leg.jpAddress && (
                    <button
                      type="button"
                      onClick={() => handleCopy(leg.jpAddress!)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1.5 text-[12px] text-[#5E5A51] active:bg-[#EFECE4]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      复制地址
                    </button>
                  )}
                  {leg.jpName && leg.jpAddress && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTaxi({
                          cnName: leg.title,
                          jpName: leg.jpName!,
                          romaji: leg.romaji,
                          jpAddress: leg.jpAddress!,
                          mapsQuery: leg.mapsQuery,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1.5 text-[12px] text-[#5E5A51] active:bg-[#EFECE4]"
                    >
                      <CarTaxiFront className="h-3.5 w-3.5" aria-hidden="true" />
                      打车卡
                    </button>
                  )}

                  {editMode && (
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickDoneToggle(rec)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E5E0D5] bg-white px-2.5 py-1 text-[12px] text-[#266041]"
                        title="标记已去/恢复"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {isDone ? '恢复' : '已去'}
                      </button>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMove(index, -1)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E0D5] bg-white text-[#5E5A51] disabled:opacity-30"
                        aria-label="上移"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === dayLegs.length - 1}
                        onClick={() => handleMove(index, 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E0D5] bg-white text-[#5E5A51] disabled:opacity-30"
                        aria-label="下移"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditLeg(rec)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#264673] px-2.5 py-1 text-[12px] font-medium text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        编辑
                      </button>
                    </div>
                  )}
                </div>

                {editMode && (
                  <p className="mt-2 text-[11px] text-[#8A8478]">
                    最后更新：{rec.updated_by} · {formatRelativeTime(rec.updated_at)}
                  </p>
                )}
              </article>
            </div>
          );
        })}

        {editMode && (
          <button
            type="button"
            onClick={openAddLeg}
            className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#264673]/50 bg-[#264673]/[0.04] py-3.5 text-[14px] font-medium text-[#264673] active:bg-[#264673]/10"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            给 Day {selectedDay}（{dayMeta.shortDate}）添加一条行程
          </button>
        )}
      </div>

      {/* Edit / Create Leg Bottom Sheet */}
      <BottomSheet
        open={Boolean(editingLeg)}
        onClose={() => setEditingLeg(null)}
        title={editingLeg?.id ? '编辑行程条目' : `新增 Day ${selectedDay} 行程`}
        subtitle="保存后双方手机实时同步"
        footer={
          editingLeg && (
            <div className="flex items-center gap-2">
              {editingLeg.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteRecord(editingLeg.id!);
                    setEditingLeg(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              )}
              <button
                type="submit"
                form="leg-edit-form"
                className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                保存修改
              </button>
            </div>
          )
        }
      >
        {editingLeg && (
          <form id="leg-edit-form" onSubmit={handleSaveLeg} className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">日期</label>
                <select
                  value={editingLeg.dayNum}
                  onChange={(e) =>
                    setEditingLeg({ ...editingLeg, dayNum: Number(e.target.value) })
                  }
                  className="input-base"
                >
                  {tripDays.map((d) => (
                    <option key={d.day} value={d.day}>
                      D{d.day} {d.shortDate}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">时间</label>
                <input
                  value={editingLeg.form.time}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, time: e.target.value },
                    })
                  }
                  placeholder="如 14:30"
                  className="input-base tnum"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">状态</label>
                <select
                  value={editingLeg.form.status}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, status: e.target.value as LegStatus },
                    })
                  }
                  className="input-base"
                >
                  <option value="booked">已订</option>
                  <option value="planned">已排</option>
                  <option value="tbd">待定</option>
                  <option value="done">已去</option>
                  <option value="skipped">跳过</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                标题（必填）
              </label>
              <input
                required
                value={editingLeg.form.title}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, title: e.target.value },
                  })
                }
                placeholder="如：晚餐：涩谷天妇罗"
                className="input-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">分类</label>
                <select
                  value={editingLeg.form.category}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, category: e.target.value as LegCategory },
                    })
                  }
                  className="input-base"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                  价格备注（填 JPY，自动换算 RMB）
                </label>
                <input
                  value={editingLeg.form.priceText || ''}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, priceText: e.target.value },
                    })
                  }
                  placeholder="如 8,800 JPY/人"
                  className="input-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                  日文官方店名/地名
                </label>
                <input
                  value={editingLeg.form.jpName || ''}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, jpName: e.target.value },
                    })
                  }
                  placeholder="用于准确导航与打车卡"
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">罗马音</label>
                <input
                  value={editingLeg.form.romaji || ''}
                  onChange={(e) =>
                    setEditingLeg({
                      ...editingLeg,
                      form: { ...editingLeg.form, romaji: e.target.value },
                    })
                  }
                  placeholder="如 Tempura Mashiro"
                  className="input-base"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                精确日文街道地址（推荐填，防导航迷路）
              </label>
              <input
                value={editingLeg.form.jpAddress || ''}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, jpAddress: e.target.value },
                  })
                }
                placeholder="如 東京都渋谷区渋谷3-21-3"
                className="input-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                出发地（用于一键查电车换乘，选填）
              </label>
              <input
                value={editingLeg.form.originMapsQuery || ''}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, originMapsQuery: e.target.value },
                  })
                }
                placeholder="如 起始车站或酒店日文名"
                className="input-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                手把手交通步骤（每行一步，选填）
              </label>
              <textarea
                rows={3}
                value={(editingLeg.form.transitSteps || []).join('\n')}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, transitSteps: e.target.value.split('\n') },
                  })
                }
                placeholder="每行写一步：坐什么线、往哪个方向、坐几站、从哪个出口出…"
                className="input-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">详情备注</label>
              <textarea
                rows={3}
                value={editingLeg.form.detail}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, detail: e.target.value },
                  })
                }
                placeholder="交通衔接、预约要求、开门时间、避坑提示…"
                className="input-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                重点提醒（高亮警示条，选填）
              </label>
              <input
                value={editingLeg.form.alert || ''}
                onChange={(e) =>
                  setEditingLeg({
                    ...editingLeg,
                    form: { ...editingLeg.form, alert: e.target.value },
                  })
                }
                placeholder="如：勿迟到 / 仅收现金 / 需提前取票"
                className="input-base"
              />
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
};
