import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CarTaxiFront,
  Copy,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { StatusBadge } from '../components/StatusBadge';
import type { TaxiCardTarget } from '../components/TaxiCardModal';
import { annotateJpyText, buildMapsUrl, copyToClipboard, generateId } from '../lib/maps';
import { useTrip } from '../lib/tripStore';
import {
  FALLBACK_DAYS,
  type LegPayload,
  type MealPayload,
  type MealSlotType,
  type MealStatus,
  type RestaurantCity,
  type RestaurantPayload,
  type TripRecord,
} from '../types/trip';

interface FoodViewProps {
  onJumpToDay: (day: number) => void;
  onOpenTaxi: (target: TaxiCardTarget) => void;
}

const CITIES: Array<'全部' | RestaurantCity> = ['全部', '富士山', '东京', '札幌', '洞爷湖', '函馆'];
const MEAL_STATUSES: MealStatus[] = [
  '已订',
  '已定首选',
  '含早',
  '待取号',
  '待决抢位',
  '待酒店代订',
  '备选',
  '待确认',
  '未定',
  '不吃',
];

const EMPTY_RESTAURANT: RestaurantPayload = {
  name: '',
  jpName: '',
  romaji: '',
  city: '东京',
  area: '',
  dayHint: '',
  status: '备选',
  priceText: '',
  recommended: '',
  hours: '',
  closedDays: '',
  jpAddress: '',
  mapsQuery: '',
  note: '',
  sourceUrl: '',
};

export const FoodView: React.FC<FoodViewProps> = ({ onJumpToDay, onOpenTaxi }) => {
  const { activeRecords, meta, editMode, upsertRecord, softDeleteRecord, showToast } = useTrip();
  const tripDays = meta.days && meta.days.length > 0 ? meta.days : FALLBACK_DAYS;

  const [subTab, setSubTab] = useState<'pool' | 'daily'>('pool');
  const [cityFilter, setCityFilter] = useState<'全部' | RestaurantCity>('全部');
  const [statusFilter, setStatusFilter] = useState<'全部' | '已订' | '待处理' | '备选'>('全部');
  const [searchText, setSearchText] = useState('');

  const [editingRest, setEditingRest] = useState<{
    id: string | null;
    sortOrder: number;
    form: RestaurantPayload;
  } | null>(null);

  const [promoteTarget, setPromoteTarget] = useState<{
    rest: TripRecord<RestaurantPayload>;
    dayNum: number;
    time: string;
  } | null>(null);

  const [editingMeal, setEditingMeal] = useState<{
    id: string | null;
    dayNum: number;
    sortOrder: number;
    form: MealPayload;
  } | null>(null);

  const restaurants = useMemo(
    () => activeRecords.filter((r) => r.kind === 'restaurant') as TripRecord<RestaurantPayload>[],
    [activeRecords]
  );

  const meals = useMemo(
    () => activeRecords.filter((r) => r.kind === 'meal') as TripRecord<MealPayload>[],
    [activeRecords]
  );

  const filteredRestaurants = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return restaurants.filter((r) => {
      const p = r.payload;
      if (cityFilter !== '全部' && p.city !== cityFilter) return false;
      if (statusFilter === '已订' && !['已订', '已定首选'].includes(p.status)) return false;
      if (
        statusFilter === '待处理' &&
        !['待取号', '待决抢位', '待酒店代订', '待确认', '未定'].includes(p.status)
      ) {
        return false;
      }
      if (statusFilter === '备选' && p.status !== '备选') return false;
      if (q) {
        const hay = `${p.name} ${p.jpName} ${p.romaji} ${p.area} ${p.recommended || ''} ${p.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [restaurants, cityFilter, statusFilter, searchText]);

  const mealStats = useMemo(() => {
    let booked = 0;
    let pending = 0;
    for (const m of meals) {
      if (['已订', '含早', '已定首选'].includes(m.payload.status)) booked += 1;
      else if (['未定', '待确认', '待取号', '待决抢位', '待酒店代订'].includes(m.payload.status)) {
        pending += 1;
      }
    }
    return { booked, pending };
  }, [meals]);

  const openAddRestaurant = () => {
    const maxSort = restaurants.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
    setEditingRest({
      id: null,
      sortOrder: maxSort + 10,
      form: {
        ...EMPTY_RESTAURANT,
        city: cityFilter === '全部' ? '东京' : cityFilter,
      },
    });
  };

  const handleSaveRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRest || !editingRest.form.name.trim()) return;
    const f = editingRest.form;
    const mapsQuery =
      f.mapsQuery.trim() || [f.jpName.trim(), f.jpAddress.trim()].filter(Boolean).join(' ') || f.name.trim();

    await upsertRecord<RestaurantPayload>({
      id: editingRest.id || generateId('rest'),
      kind: 'restaurant',
      day_num: null,
      sort_order: editingRest.sortOrder,
      payload: {
        ...f,
        name: f.name.trim(),
        jpName: f.jpName.trim() || f.name.trim(),
        romaji: f.romaji.trim(),
        area: f.area.trim(),
        priceText: f.priceText.trim() || '价格待补',
        jpAddress: f.jpAddress.trim(),
        mapsQuery,
        dayHint: f.dayHint?.trim() || undefined,
        recommended: f.recommended?.trim() || undefined,
        hours: f.hours?.trim() || undefined,
        closedDays: f.closedDays?.trim() || undefined,
        note: f.note?.trim() || undefined,
        sourceUrl: f.sourceUrl?.trim() || undefined,
      },
    });
    showToast(editingRest.id ? '已更新餐厅信息' : '已加入想吃的餐厅池', 'success');
    setEditingRest(null);
  };

  const handlePromoteToDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteTarget) return;
    const p = promoteTarget.rest.payload;
    const dayLegs = activeRecords.filter(
      (r) => r.kind === 'leg' && r.day_num === promoteTarget.dayNum
    );
    const maxSort = dayLegs.reduce((acc, r) => Math.max(acc, r.sort_order), 0);

    await upsertRecord<LegPayload>({
      id: generateId(`leg-d${promoteTarget.dayNum}`),
      kind: 'leg',
      day_num: promoteTarget.dayNum,
      sort_order: maxSort + 10,
      payload: {
        time: promoteTarget.time.trim() || '18:00',
        title: `餐饮：${p.name}`,
        jpName: p.jpName,
        romaji: p.romaji || undefined,
        jpAddress: p.jpAddress || undefined,
        mapsQuery: p.mapsQuery,
        category: 'food',
        status: p.status === '已订' ? 'booked' : 'planned',
        priceText: p.priceText,
        detail: [p.recommended ? `推荐：${p.recommended}` : '', p.hours ? `营业：${p.hours}` : '', p.note || '']
          .filter(Boolean)
          .join('；'),
      },
    });
    const d = promoteTarget.dayNum;
    setPromoteTarget(null);
    showToast(`已将「${p.name}」排入 Day ${d} 行程`, 'success');
    onJumpToDay(d);
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeal || !editingMeal.form.title.trim()) return;
    await upsertRecord<MealPayload>({
      id: editingMeal.id || generateId(`meal-d${editingMeal.dayNum}`),
      kind: 'meal',
      day_num: editingMeal.dayNum,
      sort_order: editingMeal.sortOrder,
      payload: {
        ...editingMeal.form,
        title: editingMeal.form.title.trim(),
        time: editingMeal.form.time?.trim() || undefined,
        priceText: editingMeal.form.priceText?.trim() || undefined,
        note: editingMeal.form.note?.trim() || undefined,
      },
    });
    showToast('已更新餐食安排', 'success');
    setEditingMeal(null);
  };

  return (
    <div className="space-y-3">
      {/* Top Sub-tab Switcher + Always-accessible Add Restaurant button */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 rounded-xl border border-[#E5E0D5] bg-[#EFECE4] p-1">
          <button
            type="button"
            onClick={() => setSubTab('pool')}
            className={`rounded-lg py-1.5 text-[13px] font-medium transition ${
              subTab === 'pool' ? 'bg-white text-[#1A1916] shadow-xs' : 'text-[#5E5A51]'
            }`}
          >
            餐厅备选库 ({restaurants.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('daily')}
            className={`rounded-lg py-1.5 text-[13px] font-medium transition ${
              subTab === 'daily' ? 'bg-white text-[#1A1916] shadow-xs' : 'text-[#5E5A51]'
            }`}
          >
            每日三餐总览
          </button>
        </div>

        {subTab === 'pool' && (
          <button
            type="button"
            onClick={openAddRestaurant}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#264673] px-3 py-2 text-[13px] font-medium text-white active:scale-95"
          >
            <Plus className="h-4 w-4" />
            加餐厅
          </button>
        )}
      </div>

      {subTab === 'pool' ? (
        <>
          {/* Filters */}
          <div className="space-y-2 rounded-2xl border border-[#E5E0D5] bg-white p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A8478]" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="搜店名、菜品、商圈（如 烧肉 / 银座 / 芝士）"
                className="w-full rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] py-2 pr-3 pl-9 text-[13px] text-[#1A1916] focus:border-[#264673] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCityFilter(c)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-medium ${
                    cityFilter === c
                      ? 'bg-[#264673] text-white'
                      : 'bg-[#F6F4EE] text-[#5E5A51]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              {(['全部', '已订', '待处理', '备选'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg border px-2 py-0.5 text-[11.5px] font-medium ${
                    statusFilter === st
                      ? 'border-[#1A1916] bg-[#1A1916] text-white'
                      : 'border-[#E5E0D5] bg-white text-[#5E5A51]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Restaurant List */}
          <div className="space-y-2.5">
            {filteredRestaurants.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#D6D0C2] bg-white/70 p-6 text-center text-[13px] text-[#5E5A51]">
                没有匹配的餐厅，点右上角「+ 加餐厅」随时录入新发现的好店。
              </div>
            )}

            {filteredRestaurants.map((rec) => {
              const r = rec.payload;
              return (
                <article
                  key={rec.id}
                  className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[11px] font-medium text-[#5E5A51]">
                          {r.city}
                          {r.area ? ` · ${r.area}` : ''}
                        </span>
                        {r.dayHint && (
                          <span className="tnum text-[11.5px] font-medium text-[#264673]">
                            {r.dayHint}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-[15px] font-semibold text-[#1A1916]">{r.name}</h3>
                      <p className="text-[12px] text-[#5E5A51]">
                        {r.jpName}
                        {r.romaji ? ` · ${r.romaji}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>

                  <div className="mt-2 space-y-1 text-[12.5px] text-[#36332D]">
                    <p className="tnum font-medium text-[#1A1916]">
                      参考价格：{annotateJpyText(r.priceText, meta.jpyRate)}
                    </p>
                    {r.recommended && <p>推荐：{r.recommended}</p>}
                    {r.hours && <p>营业：{r.hours}{r.closedDays ? `（定休：${r.closedDays}）` : ''}</p>}
                    {r.note && <p className="text-[#5E5A51]">{annotateJpyText(r.note, meta.jpyRate)}</p>}
                    {r.jpAddress && <p className="text-[11.5px] text-[#6E695F]">{r.jpAddress}</p>}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <a
                      href={buildMapsUrl(r.mapsQuery, `${r.jpName} ${r.jpAddress}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#264673]/10 px-2.5 py-1 text-[12px] font-medium text-[#264673]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Google Maps
                    </a>
                    {r.jpAddress && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(r.jpAddress);
                          showToast(ok ? '已复制日文地址' : '复制失败', ok ? 'success' : 'warn');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[12px] text-[#5E5A51]"
                      >
                        <Copy className="h-3 w-3" />
                        复制地址
                      </button>
                    )}
                    {r.jpAddress && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTaxi({
                            cnName: r.name,
                            jpName: r.jpName,
                            romaji: r.romaji,
                            jpAddress: r.jpAddress,
                            mapsQuery: r.mapsQuery,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[12px] text-[#5E5A51]"
                      >
                        <CarTaxiFront className="h-3 w-3" />
                        打车卡
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPromoteTarget({
                          rest: rec,
                          dayNum: rec.day_num || 4,
                          time: '18:30',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#266041]/30 bg-[#266041]/[0.07] px-2.5 py-1 text-[12px] font-medium text-[#266041]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      排入行程
                    </button>
                    {r.sourceUrl && (
                      <a
                        href={r.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 rounded-lg border border-[#E5E0D5] px-2 py-1 text-[12px] text-[#5E5A51]"
                      >
                        链接
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {editMode && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingRest({
                            id: rec.id,
                            sortOrder: rec.sort_order,
                            form: { ...EMPTY_RESTAURANT, ...r },
                          })
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#264673] px-2 py-1 text-[12px] font-medium text-white"
                      >
                        <Edit3 className="h-3 w-3" />
                        编辑
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        /* Daily Meals Overview */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-[12.5px]">
            <span className="text-[#5E5A51]">10 天餐食进度</span>
            <div className="tnum flex items-center gap-3">
              <span className="font-medium text-[#266041]">已落实 {mealStats.booked}</span>
              <span className="font-medium text-[#B23226]">待定/待确认 {mealStats.pending}</span>
            </div>
          </div>

          {tripDays.map((d) => {
            const dayMeals = meals
              .filter((m) => m.day_num === d.day)
              .sort((a, b) => a.sort_order - b.sort_order);

            return (
              <section key={d.day} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onJumpToDay(d.day)}
                    className="text-left"
                  >
                    <span className="tnum text-[13px] font-semibold text-[#264673]">
                      D{d.day} {d.shortDate} {d.weekday}
                    </span>
                    <span className="ml-2 text-[12px] text-[#5E5A51]">{d.area}</span>
                  </button>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() => {
                        const maxSort = dayMeals.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
                        setEditingMeal({
                          id: null,
                          dayNum: d.day,
                          sortOrder: maxSort + 10,
                          form: { slot: '晚餐', time: '18:30', title: '', status: '未定' },
                        });
                      }}
                      className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#264673]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      加一餐
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#F0EDE6]">
                  {dayMeals.map((rec) => {
                    const m = rec.payload;
                    return (
                      <div
                        key={rec.id}
                        onClick={() => {
                          if (editMode) {
                            setEditingMeal({
                              id: rec.id,
                              dayNum: d.day,
                              sortOrder: rec.sort_order,
                              form: { ...m },
                            });
                          } else {
                            onJumpToDay(d.day);
                          }
                        }}
                        className="flex cursor-pointer items-start justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="w-[54px] shrink-0 text-[12px] font-medium text-[#5E5A51]">
                              {m.slot}
                            </span>
                            <span className="text-[13.5px] font-medium text-[#1A1916]">
                              {m.title}
                            </span>
                          </div>
                          {(m.time || m.priceText || m.note) && (
                            <p className="mt-0.5 pl-[62px] text-[12px] text-[#5E5A51]">
                              {[
                                m.time,
                                m.priceText ? annotateJpyText(m.priceText, meta.jpyRate) : undefined,
                                m.note ? annotateJpyText(m.note, meta.jpyRate) : undefined,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                        <StatusBadge status={m.status} />
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add/Edit Restaurant Bottom Sheet */}
      <BottomSheet
        open={Boolean(editingRest)}
        onClose={() => setEditingRest(null)}
        title={editingRest?.id ? '编辑餐厅' : '添加想吃的餐厅'}
        subtitle="知怡和东东随时都能新增，商量好后可一键排入行程"
        footer={
          editingRest && (
            <div className="flex items-center gap-2">
              {editingRest.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteRecord(editingRest.id!);
                    setEditingRest(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              )}
              <button
                type="submit"
                form="rest-edit-form"
                className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                保存餐厅
              </button>
            </div>
          )
        }
      >
        {editingRest && (
          <form id="rest-edit-form" onSubmit={handleSaveRestaurant} className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                店名（中文易读名，必填）
              </label>
              <input
                required
                value={editingRest.form.name}
                onChange={(e) =>
                  setEditingRest({
                    ...editingRest,
                    form: { ...editingRest.form, name: e.target.value },
                  })
                }
                placeholder="如：招牌拉面 / 烤肉店"
                className="input-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">城市</label>
                <select
                  value={editingRest.form.city}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, city: e.target.value as RestaurantCity },
                    })
                  }
                  className="input-base"
                >
                  {CITIES.filter((c) => c !== '全部').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">状态</label>
                <select
                  value={editingRest.form.status}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, status: e.target.value as MealStatus },
                    })
                  }
                  className="input-base"
                >
                  {MEAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">日文原名</label>
                <input
                  value={editingRest.form.jpName}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, jpName: e.target.value },
                    })
                  }
                  placeholder="日文官方店名"
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">罗马音</label>
                <input
                  value={editingRest.form.romaji}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, romaji: e.target.value },
                    })
                  }
                  placeholder="如 Pan Mezon"
                  className="input-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">商圈</label>
                <input
                  value={editingRest.form.area}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, area: e.target.value },
                    })
                  }
                  placeholder="如 新宿 / 薄野"
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                  参考价（填 JPY，自动换算 RMB）
                </label>
                <input
                  value={editingRest.form.priceText}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, priceText: e.target.value },
                    })
                  }
                  placeholder="如 3,000 JPY/人"
                  className="input-base"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                日文精确地址（Google Maps 导航依据）
              </label>
              <input
                value={editingRest.form.jpAddress}
                onChange={(e) =>
                  setEditingRest({
                    ...editingRest,
                    form: { ...editingRest.form, jpAddress: e.target.value },
                  })
                }
                placeholder="粘贴日文地址（含区/町/番地）"
                className="input-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">计划日期</label>
                <input
                  value={editingRest.form.dayHint || ''}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, dayHint: e.target.value },
                    })
                  }
                  placeholder="如 01/01 晚餐备选"
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">营业时间</label>
                <input
                  value={editingRest.form.hours || ''}
                  onChange={(e) =>
                    setEditingRest({
                      ...editingRest,
                      form: { ...editingRest.form, hours: e.target.value },
                    })
                  }
                  placeholder="如 11:30–21:30"
                  className="input-base"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                推荐菜 / 备注
              </label>
              <textarea
                rows={2}
                value={editingRest.form.note || ''}
                onChange={(e) =>
                  setEditingRest({
                    ...editingRest,
                    form: { ...editingRest.form, note: e.target.value },
                  })
                }
                placeholder="必点菜、是否需预约、现金限制等"
                className="input-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                参考链接（小红书 / Tabelog，选填）
              </label>
              <input
                value={editingRest.form.sourceUrl || ''}
                onChange={(e) =>
                  setEditingRest({
                    ...editingRest,
                    form: { ...editingRest.form, sourceUrl: e.target.value },
                  })
                }
                placeholder="https://..."
                className="input-base"
              />
            </div>
          </form>
        )}
      </BottomSheet>

      {/* Promote Restaurant to Day Schedule Sheet */}
      <BottomSheet
        open={Boolean(promoteTarget)}
        onClose={() => setPromoteTarget(null)}
        title="排入哪一天行程？"
        subtitle={promoteTarget?.rest.payload.name}
        footer={
          <button
            type="submit"
            form="promote-rest-form"
            className="w-full rounded-xl bg-[#266041] py-2.5 text-[14px] font-medium text-white"
          >
            确认排入行程
          </button>
        }
      >
        {promoteTarget && (
          <form id="promote-rest-form" onSubmit={handlePromoteToDay} className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">选择日期</label>
              <select
                value={promoteTarget.dayNum}
                onChange={(e) =>
                  setPromoteTarget({ ...promoteTarget, dayNum: Number(e.target.value) })
                }
                className="input-base"
              >
                {tripDays.map((d) => (
                  <option key={d.day} value={d.day}>
                    Day {d.day} · {d.shortDate} {d.weekday}（{d.area}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">预计时间</label>
              <input
                value={promoteTarget.time}
                onChange={(e) => setPromoteTarget({ ...promoteTarget, time: e.target.value })}
                placeholder="如 18:30"
                className="input-base tnum"
              />
            </div>
          </form>
        )}
      </BottomSheet>

      {/* Edit Daily Meal Slot Sheet */}
      <BottomSheet
        open={Boolean(editingMeal)}
        onClose={() => setEditingMeal(null)}
        title={editingMeal?.id ? `编辑 Day ${editingMeal.dayNum} 餐食` : `添加 Day ${editingMeal?.dayNum} 餐食`}
        footer={
          editingMeal && (
            <div className="flex items-center gap-2">
              {editingMeal.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteRecord(editingMeal.id!);
                    setEditingMeal(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              )}
              <button
                type="submit"
                form="meal-edit-form"
                className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                保存餐食
              </button>
            </div>
          )
        }
      >
        {editingMeal && (
          <form id="meal-edit-form" onSubmit={handleSaveMeal} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">餐次</label>
                <select
                  value={editingMeal.form.slot}
                  onChange={(e) =>
                    setEditingMeal({
                      ...editingMeal,
                      form: { ...editingMeal.form, slot: e.target.value as MealSlotType },
                    })
                  }
                  className="input-base"
                >
                  {(['早餐', '午餐', '甜品/咖啡', '晚餐', '夜宵'] as MealSlotType[]).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">时间</label>
                <input
                  value={editingMeal.form.time || ''}
                  onChange={(e) =>
                    setEditingMeal({
                      ...editingMeal,
                      form: { ...editingMeal.form, time: e.target.value },
                    })
                  }
                  placeholder="12:30"
                  className="input-base tnum"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">状态</label>
                <select
                  value={editingMeal.form.status}
                  onChange={(e) =>
                    setEditingMeal({
                      ...editingMeal,
                      form: { ...editingMeal.form, status: e.target.value as MealStatus },
                    })
                  }
                  className="input-base"
                >
                  {MEAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">餐厅/安排</label>
              <input
                required
                value={editingMeal.form.title}
                onChange={(e) =>
                  setEditingMeal({
                    ...editingMeal,
                    form: { ...editingMeal.form, title: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">价格（填 JPY，自动换算 RMB）</label>
                <input
                  value={editingMeal.form.priceText || ''}
                  onChange={(e) =>
                    setEditingMeal({
                      ...editingMeal,
                      form: { ...editingMeal.form, priceText: e.target.value },
                    })
                  }
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">备注</label>
                <input
                  value={editingMeal.form.note || ''}
                  onChange={(e) =>
                    setEditingMeal({
                      ...editingMeal,
                      form: { ...editingMeal.form, note: e.target.value },
                    })
                  }
                  className="input-base"
                />
              </div>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
};
