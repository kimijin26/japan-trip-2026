import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CarTaxiFront,
  CheckCircle2,
  CloudSnow,
  Copy,
  Edit3,
  MapPin,
  Navigation,
  Plus,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { StatusBadge } from '../components/StatusBadge';
import type { TaxiCardTarget } from '../components/TaxiCardModal';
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
};

export const DaysView: React.FC<DaysViewProps> = ({
  selectedDay,
  onSelectDay,
  weather,
  onOpenWeather,
  onOpenTaxi,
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

  const dayMeta = tripDays.find((d) => d.day === selectedDay) || tripDays[0];

  const allLegs = useMemo(
    () => activeRecords.filter((r) => r.kind === 'leg') as TripRecord<LegPayload>[],
    [activeRecords]
  );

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
    <div className="space-y-3">
      {/* Horizontal 10-Day Switcher */}
      <div className="sticky top-[53px] z-20 -mx-4 border-b border-[#E5E0D5] bg-[#F6F4EE]/95 px-4 py-2 backdrop-blur">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {tripDays.map((d) => {
            const active = d.day === selectedDay;
            const tbdCount = dayTbdCounts[d.day] || 0;
            return (
              <button
                key={d.day}
                type="button"
                onClick={() => onSelectDay(d.day)}
                className={`relative flex shrink-0 flex-col items-center rounded-xl border px-3 py-1.5 transition ${
                  active
                    ? 'border-[#264673] bg-[#264673] text-white'
                    : 'border-[#E5E0D5] bg-white text-[#1A1916]'
                }`}
              >
                <span className="tnum text-[11px] font-medium opacity-80">D{d.day}</span>
                <span className="tnum text-[13px] font-semibold leading-tight">{d.shortDate}</span>
                {tbdCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 h-2 w-2 rounded-full ${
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
            <div className="flex items-center gap-2 text-[12px] text-[#5E5A51]">
              <span className="tnum font-medium text-[#264673]">
                Day {dayMeta.day} · {dayMeta.shortDate} {dayMeta.weekday}
              </span>
              <span>{dayMeta.area}</span>
            </div>
            <h2 className="mt-0.5 text-[18px] font-semibold leading-snug text-[#1A1916]">
              {dayMeta.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onOpenWeather(dayMeta.weatherCity)}
            className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1.5 text-left active:bg-[#EFECE4]"
          >
            <CloudSnow className="h-4 w-4 text-[#264673]" />
            <div>
              <div className="text-[11px] leading-none text-[#5E5A51]">
                {WEATHER_CITIES[dayMeta.weatherCity].name}
              </div>
              <div className="tnum mt-0.5 text-[12px] font-medium leading-none text-[#1A1916]">
                {weatherLabel}
              </div>
            </div>
          </button>
        </div>

        {stayRecord && dayMeta.day < 10 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#5E5A51]">当晚住宿</span>
                <StatusBadge status={stayRecord.payload.status} />
              </div>
              <p className="mt-0.5 truncate text-[13px] font-medium text-[#1A1916]">
                {stayRecord.payload.name}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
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
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCD6C8] bg-white px-2 py-1 text-[12px] font-medium text-[#1A1916] active:bg-[#EFECE4]"
              >
                <CarTaxiFront className="h-3.5 w-3.5 text-[#264673]" />
                打车卡
              </button>
              <a
                href={buildMapsUrl(stayRecord.payload.mapsQuery, stayRecord.payload.jpName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#264673] px-2 py-1 text-[12px] font-medium text-white"
              >
                <MapPin className="h-3.5 w-3.5" />
                导航
              </a>
            </div>
          </div>
        )}

        {dayMeta.summaryAlert && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#B23226]/25 bg-[#B23226]/[0.05] px-3 py-2 text-[12.5px] leading-relaxed text-[#8F261C]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B23226]" />
            <span>{dayMeta.summaryAlert}</span>
          </div>
        )}
      </section>

      {/* Timeline Legs */}
      <div className="space-y-2.5">
        {dayLegs.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#D6D0C2] bg-white/70 p-6 text-center text-[13px] text-[#5E5A51]">
            这一天还没有安排行程。打开右上角「编辑」可随时添加。
          </div>
        )}

        {dayLegs.map((rec, index) => {
          const leg = rec.payload;
          const isDone = leg.status === 'done';
          const isSkipped = leg.status === 'skipped';
          const hasLocation = Boolean(leg.mapsQuery || leg.jpAddress);
          const originQuery =
            leg.originMapsQuery ||
            (index > 0
              ? dayLegs[index - 1].payload.mapsQuery || dayLegs[index - 1].payload.jpAddress
              : undefined);
          const destQuery =
            leg.mapsQuery || [leg.jpName, leg.jpAddress].filter(Boolean).join(' ');
          const hasDirections = Boolean(originQuery && destQuery && originQuery !== destQuery);

          return (
            <article
              key={rec.id}
              onClick={() => {
                if (editMode) openEditLeg(rec);
              }}
              className={`rounded-2xl border bg-white p-3.5 transition ${
                editMode ? 'cursor-pointer border-[#264673]/35 active:bg-[#FAF9F5]' : 'border-[#E5E0D5]'
              } ${isDone || isSkipped ? 'opacity-70' : ''}`}
            >
              <div className="flex items-start gap-3">
                {/* Time Rail */}
                <div className="w-[48px] shrink-0 pt-0.5">
                  <div className="tnum text-[14px] font-semibold text-[#264673]">{leg.time}</div>
                  <div className="mt-1 inline-block rounded bg-[#EFECE4] px-1.5 py-0.5 text-[10px] font-medium text-[#5E5A51]">
                    {CATEGORY_LABELS[leg.category]}
                  </div>
                </div>

                {/* Main Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`text-[15px] font-semibold leading-snug text-[#1A1916] ${
                        isSkipped ? 'line-through' : ''
                      }`}
                    >
                      {leg.title}
                    </h3>
                    <StatusBadge status={leg.status} />
                  </div>

                  {leg.jpName && (
                    <p className="mt-0.5 text-[12px] text-[#5E5A51]">
                      {leg.jpName}
                      {leg.romaji ? ` · ${leg.romaji}` : ''}
                    </p>
                  )}

                  {(leg.duration || leg.priceText) && (
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[12px]">
                      {leg.duration && (
                        <span className="tnum rounded-md bg-[#F6F4EE] px-2 py-0.5 text-[#5E5A51]">
                          耗时 {leg.duration}
                        </span>
                      )}
                      {leg.priceText && (
                        <span className="tnum rounded-md bg-[#F6F4EE] px-2 py-0.5 font-medium text-[#1A1916]">
                          {annotateJpyText(leg.priceText, meta.jpyRate)}
                        </span>
                      )}
                    </div>
                  )}

                  {leg.detail && (
                    <p className="mt-2 text-[13px] leading-relaxed text-[#36332D]">
                      {annotateJpyText(leg.detail, meta.jpyRate)}
                    </p>
                  )}

                  {leg.transitSteps && leg.transitSteps.length > 0 && (
                    <div className="mt-2.5 rounded-xl border border-[#264673]/20 bg-[#264673]/[0.04] p-2.5">
                      <div className="mb-1.5 text-[11.5px] font-semibold text-[#264673]">
                        手把手交通与防迷路指引
                      </div>
                      <ol className="space-y-1.5 text-[12.5px] leading-relaxed text-[#25231F]">
                        {leg.transitSteps.map((step, sIdx) => (
                          <li key={sIdx} className="flex items-start gap-2">
                            <span className="tnum mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#264673] text-[10px] font-bold text-white">
                              {sIdx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {leg.alert && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#A65E09]/25 bg-[#A65E09]/[0.06] px-2.5 py-1.5 text-[12px] leading-relaxed text-[#824906]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A65E09]" />
                      <span>{annotateJpyText(leg.alert, meta.jpyRate)}</span>
                    </div>
                  )}

                  {leg.jpAddress && (
                    <p className="mt-2 text-[11.5px] text-[#6E695F]">{leg.jpAddress}</p>
                  )}

                  {/* Actions Row */}
                  <div
                    className="mt-2.5 flex flex-wrap items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {hasDirections && (
                      <a
                        href={buildDirectionsUrl(originQuery!, destQuery)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#264673] px-2.5 py-1 text-[12px] font-medium text-white active:opacity-90"
                      >
                        <Navigation className="h-3 w-3" />
                        路线换乘
                      </a>
                    )}
                    {hasLocation && (
                      <a
                        href={buildMapsUrl(leg.mapsQuery, `${leg.jpName || ''} ${leg.jpAddress || ''}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#264673]/10 px-2.5 py-1 text-[12px] font-medium text-[#264673] active:bg-[#264673]/20"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {hasDirections ? '终点定位' : 'Google Maps'}
                      </a>
                    )}
                    {leg.jpAddress && (
                      <button
                        type="button"
                        onClick={() => handleCopy(leg.jpAddress!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[12px] text-[#5E5A51] active:bg-[#EFECE4]"
                      >
                        <Copy className="h-3 w-3" />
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[12px] text-[#5E5A51] active:bg-[#EFECE4]"
                      >
                        <CarTaxiFront className="h-3 w-3" />
                        打车卡
                      </button>
                    )}

                    {editMode && (
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuickDoneToggle(rec)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-white px-2 py-1 text-[12px] text-[#266041]"
                          title="标记已去/恢复"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isDone ? '恢复' : '已去'}
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMove(index, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E0D5] bg-white text-[#5E5A51] disabled:opacity-30"
                          aria-label="上移"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === dayLegs.length - 1}
                          onClick={() => handleMove(index, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E0D5] bg-white text-[#5E5A51] disabled:opacity-30"
                          aria-label="下移"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditLeg(rec)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#264673] px-2 py-1 text-[12px] font-medium text-white"
                        >
                          <Edit3 className="h-3 w-3" />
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
                </div>
              </div>
            </article>
          );
        })}

        {editMode && (
          <button
            type="button"
            onClick={openAddLeg}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#264673]/50 bg-[#264673]/[0.04] py-3.5 text-[14px] font-medium text-[#264673] active:bg-[#264673]/10"
          >
            <Plus className="h-4 w-4" />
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
