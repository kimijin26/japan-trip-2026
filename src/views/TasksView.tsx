import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { StatusBadge } from '../components/StatusBadge';
import { annotateJpyText, generateId } from '../lib/maps';
import { useTrip } from '../lib/tripStore';
import type {
  ChecklistPayload,
  ConflictPayload,
  ConflictSeverity,
  OwnerTag,
  TripRecord,
} from '../types/trip';

const CATEGORIES = [
  '证件与重要文件',
  '机票与交通预订',
  '保暖衣物',
  '鞋履',
  '相机与充电设备',
  '洗漱与日常用品',
  '冬季旅行用品',
  '出发前确认事项',
];

const OWNERS: OwnerTag[] = ['共用', '东东', '知怡'];

export const TasksView: React.FC = () => {
  const { activeRecords, meta, editMode, upsertRecord, softDeleteRecord, showToast } = useTrip();

  const [ownerFilter, setOwnerFilter] = useState<'全部' | '未完成' | OwnerTag>('全部');
  const [newLabel, setNewLabel] = useState('');
  const [newOwner, setNewOwner] = useState<OwnerTag>('共用');
  const [newCategory, setNewCategory] = useState<string>(CATEGORIES[0]);

  const [editingConflict, setEditingConflict] = useState<{
    id: string | null;
    sortOrder: number;
    form: ConflictPayload;
  } | null>(null);

  const [editingItem, setEditingItem] = useState<TripRecord<ChecklistPayload> | null>(null);

  const conflicts = useMemo(
    () => activeRecords.filter((r) => r.kind === 'conflict') as TripRecord<ConflictPayload>[],
    [activeRecords]
  );

  const checklist = useMemo(
    () => activeRecords.filter((r) => r.kind === 'checklist') as TripRecord<ChecklistPayload>[],
    [activeRecords]
  );

  const openConflictsCount = conflicts.filter((c) => !c.payload.resolved).length;
  const doneCount = checklist.filter((c) => c.payload.done).length;

  const filteredChecklist = useMemo(() => {
    return checklist.filter((item) => {
      if (ownerFilter === '未完成') return !item.payload.done;
      if (ownerFilter === '全部') return true;
      return item.payload.owner === ownerFilter;
    });
  }, [checklist, ownerFilter]);

  const groupedChecklist = useMemo(() => {
    const map = new Map<string, TripRecord<ChecklistPayload>[]>();
    for (const item of filteredChecklist) {
      const cat = item.payload.category || '其他';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return Array.from(map.entries());
  }, [filteredChecklist]);

  const handleToggleChecklist = async (rec: TripRecord<ChecklistPayload>) => {
    await upsertRecord<ChecklistPayload>({
      id: rec.id,
      kind: 'checklist',
      day_num: null,
      sort_order: rec.sort_order,
      payload: { ...rec.payload, done: !rec.payload.done },
    });
  };

  const handleCycleOwner = async (rec: TripRecord<ChecklistPayload>) => {
    const idx = OWNERS.indexOf(rec.payload.owner);
    const nextOwner = OWNERS[(idx + 1) % OWNERS.length];
    await upsertRecord<ChecklistPayload>({
      id: rec.id,
      kind: 'checklist',
      day_num: null,
      sort_order: rec.sort_order,
      payload: { ...rec.payload, owner: nextOwner },
    });
  };

  const handleQuickAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const maxSort = checklist.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
    await upsertRecord<ChecklistPayload>({
      id: generateId('chk'),
      kind: 'checklist',
      day_num: null,
      sort_order: maxSort + 10,
      payload: {
        category: newCategory,
        label: newLabel.trim(),
        owner: newOwner,
        done: false,
      },
    });
    setNewLabel('');
    showToast('已加入分工清单', 'success');
  };

  const handleToggleConflictResolved = async (
    rec: TripRecord<ConflictPayload>,
    chosenOption?: string
  ) => {
    const nextResolved = chosenOption ? true : !rec.payload.resolved;
    await upsertRecord<ConflictPayload>({
      id: rec.id,
      kind: 'conflict',
      day_num: rec.day_num,
      sort_order: rec.sort_order,
      payload: {
        ...rec.payload,
        resolved: nextResolved,
        resolution: chosenOption || rec.payload.resolution,
      },
    });
    showToast(nextResolved ? '已标记为已拍板' : '已重新打开待拍板', 'success');
  };

  const handleSaveConflict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConflict || !editingConflict.form.title.trim()) return;
    await upsertRecord<ConflictPayload>({
      id: editingConflict.id || generateId('conf'),
      kind: 'conflict',
      day_num: null,
      sort_order: editingConflict.sortOrder,
      payload: {
        ...editingConflict.form,
        title: editingConflict.form.title.trim(),
        dayHint: editingConflict.form.dayHint.trim() || '出发前',
        detail: editingConflict.form.detail.trim(),
        resolution: editingConflict.form.resolution?.trim() || undefined,
      },
    });
    showToast('已保存待拍板事项', 'success');
    setEditingConflict(null);
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Open Decisions / Conflicts */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[#1A1916]">行前待拍板</h2>
            <span className="tnum rounded-full bg-[#B23226]/12 px-2 py-0.5 text-[11.5px] font-semibold text-[#B23226]">
              {openConflictsCount} 项未决
            </span>
          </div>
          {editMode && (
            <button
              type="button"
              onClick={() => {
                const maxSort = conflicts.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
                setEditingConflict({
                  id: null,
                  sortOrder: maxSort + 10,
                  form: {
                    title: '',
                    dayHint: '出发前',
                    severity: 'normal',
                    detail: '',
                    resolved: false,
                  },
                });
              }}
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#264673]"
            >
              <Plus className="h-3.5 w-3.5" />
              新增事项
            </button>
          )}
        </div>

        <div className="space-y-2">
          {conflicts.map((rec) => {
            const c = rec.payload;
            return (
              <div
                key={rec.id}
                className={`rounded-2xl border bg-white p-3.5 ${
                  c.resolved ? 'border-[#E5E0D5] opacity-65' : 'border-[#E5E0D5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={c.resolved ? 'done' : c.severity} label={c.resolved ? '已定' : undefined} />
                      <span className="tnum text-[11.5px] font-medium text-[#5E5A51]">
                        {c.dayHint}
                      </span>
                    </div>
                    <h3
                      className={`mt-1 text-[14.5px] font-semibold text-[#1A1916] ${
                        c.resolved ? 'line-through' : ''
                      }`}
                    >
                      {c.title}
                    </h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleConflictResolved(rec)}
                      className={`rounded-lg border px-2 py-1 text-[11.5px] font-medium ${
                        c.resolved
                          ? 'border-[#E5E0D5] bg-[#FAF9F5] text-[#5E5A51]'
                          : 'border-[#266041]/30 bg-[#266041]/10 text-[#266041]'
                      }`}
                    >
                      {c.resolved ? '重开' : '已敲定'}
                    </button>
                    {editMode && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingConflict({
                            id: rec.id,
                            sortOrder: rec.sort_order,
                            form: { ...c },
                          })
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#264673] text-white"
                        aria-label="编辑"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#4A463E]">
                  {annotateJpyText(c.detail, meta.jpyRate)}
                </p>

                {c.resolution && (
                  <p className="mt-1.5 rounded-lg bg-[#266041]/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#266041]">
                    最终决定：{annotateJpyText(c.resolution, meta.jpyRate)}
                  </p>
                )}

                {!c.resolved && c.options && c.options.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {c.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleToggleConflictResolved(rec, opt)}
                        className="min-h-[36px] rounded-lg border border-[#264673]/25 bg-[#264673]/[0.06] px-3 py-1.5 text-[12px] font-medium text-[#264673] active:bg-[#264673]/15"
                      >
                        选：{opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: 48-Item Collaborative Packing & Prep Checklist */}
      <section className="space-y-3">
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#1A1916]">分工打包与行前清单</h2>
            <span className="tnum text-[13px] font-semibold text-[#266041]">
              {doneCount} / {checklist.length}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EFECE4]">
            <div
              className="h-full rounded-full bg-[#266041] transition-all"
              style={{
                width: checklist.length ? `${Math.round((doneCount / checklist.length) * 100)}%` : '0%',
              }}
            />
          </div>

          {/* Owner Filter */}
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
            {(['全部', '未完成', '东东', '知怡', '共用'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOwnerFilter(tab)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-medium ${
                  ownerFilter === tab
                    ? 'bg-[#264673] text-white'
                    : 'bg-[#F6F4EE] text-[#5E5A51]'
                }`}
              >
                {tab === '东东' || tab === '知怡' ? `${tab}带` : tab}
              </button>
            ))}
          </div>

          {/* Always-on Quick Add Bar */}
          <form onSubmit={handleQuickAddChecklist} className="mt-3 space-y-2 border-t border-[#F0EDE6] pt-3">
            <div className="flex gap-2">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="想到要带什么？输入后直接添加…"
                className="flex-1 rounded-xl border border-[#DCD6C8] bg-[#FAF9F5] px-3 py-2 text-[13.5px] focus:border-[#264673] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newLabel.trim()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#264673] px-3.5 py-2 text-[13px] font-medium text-white disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                添加
              </button>
            </div>
            <div className="flex items-center gap-2 text-[12px]">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2 py-1 text-[#5E5A51]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="flex gap-1">
                {OWNERS.map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setNewOwner(o)}
                    className={`rounded-lg px-2 py-1 text-[11.5px] font-medium ${
                      newOwner === o ? 'bg-[#1A1916] text-white' : 'bg-[#F6F4EE] text-[#5E5A51]'
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>

        {/* Grouped Checklist */}
        {groupedChecklist.map(([cat, items]) => {
          const catDone = items.filter((i) => i.payload.done).length;
          return (
            <div key={cat} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[13.5px] font-semibold text-[#1A1916]">{cat}</h3>
                <span className="tnum text-[12px] text-[#5E5A51]">
                  {catDone}/{items.length}
                </span>
              </div>
              <div className="divide-y divide-[#F0EDE6]">
                {items.map((rec) => {
                  const p = rec.payload;
                  return (
                    <div
                      key={rec.id}
                      className="flex min-h-[44px] items-center justify-between gap-2.5 py-2 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklist(rec)}
                        className="flex min-h-[40px] min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            p.done
                              ? 'border-[#266041] bg-[#266041] text-white'
                              : 'border-[#CFC8B9] bg-[#FAF9F5]'
                          }`}
                        >
                          {p.done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                        <span
                          className={`text-[14px] leading-snug ${
                            p.done ? 'text-[#8A8478] line-through' : 'text-[#1A1916]'
                          }`}
                        >
                          {p.label}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCycleOwner(rec)}
                          title="点击切换负责人"
                          className={`min-h-[30px] rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                            p.owner === '东东'
                              ? 'bg-[#264673]/10 text-[#264673]'
                              : p.owner === '知怡'
                                ? 'bg-[#B23226]/10 text-[#B23226]'
                                : 'bg-[#EFECE4] text-[#5E5A51]'
                          }`}
                        >
                          {p.owner}
                        </button>
                        {editMode && (
                          <button
                            type="button"
                            onClick={() => setEditingItem(rec)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F6F4EE] text-[#5E5A51]"
                            aria-label="编辑清单项"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* Edit Conflict Sheet */}
      <BottomSheet
        open={Boolean(editingConflict)}
        onClose={() => setEditingConflict(null)}
        title={editingConflict?.id ? '编辑待拍板事项' : '新增待拍板事项'}
        footer={
          editingConflict && (
            <div className="flex items-center gap-2">
              {editingConflict.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteRecord(editingConflict.id!);
                    setEditingConflict(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              )}
              <button
                type="submit"
                form="conflict-edit-form"
                className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                保存
              </button>
            </div>
          )
        }
      >
        {editingConflict && (
          <form id="conflict-edit-form" onSubmit={handleSaveConflict} className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">标题</label>
              <input
                required
                value={editingConflict.form.title}
                onChange={(e) =>
                  setEditingConflict({
                    ...editingConflict,
                    form: { ...editingConflict.form, title: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">时间节点</label>
                <input
                  value={editingConflict.form.dayHint}
                  onChange={(e) =>
                    setEditingConflict({
                      ...editingConflict,
                      form: { ...editingConflict.form, dayHint: e.target.value },
                    })
                  }
                  className="input-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">优先级</label>
                <select
                  value={editingConflict.form.severity}
                  onChange={(e) =>
                    setEditingConflict({
                      ...editingConflict,
                      form: { ...editingConflict.form, severity: e.target.value as ConflictSeverity },
                    })
                  }
                  className="input-base"
                >
                  <option value="urgent">紧急</option>
                  <option value="high">重要</option>
                  <option value="normal">常规</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">说明</label>
              <textarea
                rows={3}
                value={editingConflict.form.detail}
                onChange={(e) =>
                  setEditingConflict({
                    ...editingConflict,
                    form: { ...editingConflict.form, detail: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                拍板结论（选填）
              </label>
              <input
                value={editingConflict.form.resolution || ''}
                onChange={(e) =>
                  setEditingConflict({
                    ...editingConflict,
                    form: { ...editingConflict.form, resolution: e.target.value },
                  })
                }
                placeholder="敲定后记录最终结果"
                className="input-base"
              />
            </div>
          </form>
        )}
      </BottomSheet>

      {/* Edit Single Checklist Item Sheet */}
      <BottomSheet
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="编辑清单项"
        footer={
          editingItem && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await softDeleteRecord(editingItem.id);
                  setEditingItem(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
              >
                <Trash2 className="h-4 w-4" />
                删除
              </button>
              <button
                type="button"
                onClick={async () => {
                  await upsertRecord<ChecklistPayload>({
                    id: editingItem.id,
                    kind: 'checklist',
                    day_num: null,
                    sort_order: editingItem.sort_order,
                    payload: editingItem.payload,
                  });
                  showToast('已保存清单项', 'success');
                  setEditingItem(null);
                }}
                className="flex-1 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                保存
              </button>
            </div>
          )
        }
      >
        {editingItem && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">物品 / 待办</label>
              <input
                value={editingItem.payload.label}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    payload: { ...editingItem.payload, label: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">分类</label>
                <select
                  value={editingItem.payload.category}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      payload: { ...editingItem.payload, category: e.target.value },
                    })
                  }
                  className="input-base"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">负责人</label>
                <select
                  value={editingItem.payload.owner}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      payload: { ...editingItem.payload, owner: e.target.value as OwnerTag },
                    })
                  }
                  className="input-base"
                >
                  {OWNERS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
