import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Edit3, Plus, Receipt, Trash2 } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { formatCny, formatJpy, generateId } from '../lib/maps';
import { useTrip } from '../lib/tripStore';
import type {
  ExpenseCurrency,
  ExpensePayload,
  ExpenseScope,
  MetaPayload,
  PayerTag,
  TripRecord,
} from '../types/trip';

const EXPENSE_CATEGORIES = ['餐饮', '交通', '住宿', '购物', '门票体验', '其他'];

export const BudgetView: React.FC = () => {
  const { activeRecords, meta, traveler, editMode, upsertRecord, softDeleteRecord, showToast } =
    useTrip();

  const [convJpy, setConvJpy] = useState('5500');
  const [rateEditing, setRateEditing] = useState(false);
  const [rateDraft, setRateDraft] = useState(String(meta.jpyRate));
  const [scopeFilter, setScopeFilter] = useState<'all' | ExpenseScope>('all');

  const [editingExp, setEditingExp] = useState<{
    id: string | null;
    sortOrder: number;
    form: ExpensePayload;
  } | null>(null);

  const expenses = useMemo(
    () => activeRecords.filter((r) => r.kind === 'expense') as TripRecord<ExpensePayload>[],
    [activeRecords]
  );

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((r) => scopeFilter === 'all' || r.payload.scope === scopeFilter)
      .sort((a, b) => b.payload.spentOn.localeCompare(a.payload.spentOn) || b.sort_order - a.sort_order);
  }, [expenses, scopeFilter]);

  const toCny = (amount: number, currency: ExpenseCurrency) =>
    currency === 'JPY' ? amount * meta.jpyRate : amount;

  const toJpy = (amount: number, currency: ExpenseCurrency) =>
    currency === 'JPY' ? amount : meta.jpyRate > 0 ? amount / meta.jpyRate : 0;

  const summary = useMemo(() => {
    let totalCny = 0;
    let totalJpy = 0;
    let localCny = 0;
    let prepaidCny = 0;
    let paidDongCny = 0;
    let paidZhiyiCny = 0;
    let paidSharedCny = 0;
    const byCat: Record<string, number> = {};

    for (const r of expenses) {
      const p = r.payload;
      const cny = toCny(p.amount, p.currency);
      if (p.scope === 'prepaid') prepaidCny += cny;
      else localCny += cny;

      if (scopeFilter === 'all' || p.scope === scopeFilter) {
        totalCny += cny;
        totalJpy += toJpy(p.amount, p.currency);
        if (p.payer === '东东') paidDongCny += cny;
        else if (p.payer === '知怡') paidZhiyiCny += cny;
        else paidSharedCny += cny;
        byCat[p.category] = (byCat[p.category] || 0) + cny;
      }
    }

    // AA settlement between individual payers (shared pool counts as already split 50/50)
    const aaDiff = (paidDongCny - paidZhiyiCny) / 2;

    return {
      totalCny,
      totalJpy,
      localCny,
      prepaidCny,
      paidDongCny,
      paidZhiyiCny,
      paidSharedCny,
      aaDiff,
      byCat: Object.entries(byCat).sort((a, b) => b[1] - a[1]),
    };
  }, [expenses, scopeFilter, meta.jpyRate]);

  const convJpyNum = Number(convJpy) || 0;
  const convCnyVal = convJpyNum * meta.jpyRate;
  const taxFreeGap = Math.max(0, 5500 - convJpyNum);

  const handleSaveRate = async () => {
    const parsed = Number(rateDraft);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
      showToast('请输入有效汇率（如 0.048）', 'warn');
      return;
    }
    await upsertRecord<MetaPayload>({
      id: 'meta-settings',
      kind: 'meta',
      day_num: null,
      sort_order: 0,
      payload: { ...meta, jpyRate: parsed },
    });
    setRateEditing(false);
    showToast(`已将汇率更新为 1 JPY = ${parsed} CNY`, 'success');
  };

  const openAddExpense = () => {
    const maxSort = expenses.reduce((acc, r) => Math.max(acc, r.sort_order), 0);
    setEditingExp({
      id: null,
      sortOrder: maxSort + 10,
      form: {
        title: '',
        category: '餐饮',
        amount: 0,
        currency: 'JPY',
        payer: traveler,
        scope: scopeFilter === 'prepaid' ? 'prepaid' : 'local',
        spentOn: '2026-12-30',
        note: '',
      },
    });
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExp || !editingExp.form.title.trim() || editingExp.form.amount <= 0) return;
    await upsertRecord<ExpensePayload>({
      id: editingExp.id || generateId('exp'),
      kind: 'expense',
      day_num: null,
      sort_order: editingExp.sortOrder,
      payload: {
        ...editingExp.form,
        title: editingExp.form.title.trim(),
        amount: Number(editingExp.form.amount),
        note: editingExp.form.note?.trim() || undefined,
      },
    });
    showToast(editingExp.id ? '已更新账目' : '已记下一笔账', 'success');
    setEditingExp(null);
  };

  return (
    <div className="space-y-3">
      {/* Compact JPY <-> CNY Live Converter + 5,500 JPY Tax-Free Indicator */}
      <section className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1A1916]">
            <ArrowLeftRight className="h-4 w-4 text-[#264673]" />
            <span>JPY ⇄ CNY 速算</span>
          </div>
          {!rateEditing ? (
            <button
              type="button"
              onClick={() => {
                setRateDraft(String(meta.jpyRate));
                setRateEditing(true);
              }}
              className="tnum rounded-lg bg-[#F6F4EE] px-2 py-0.5 text-[11.5px] font-medium text-[#5E5A51]"
            >
              100 JPY ≈ {(meta.jpyRate * 100).toFixed(2)} CNY（改汇率）
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <input
                type="number"
                step="0.0005"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                className="tnum w-20 rounded-lg border border-[#264673] px-2 py-0.5 text-[12px]"
              />
              <button
                type="button"
                onClick={handleSaveRate}
                className="rounded-lg bg-[#264673] px-2 py-0.5 text-[11.5px] text-white"
              >
                存
              </button>
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="number"
              inputMode="decimal"
              value={convJpy}
              onChange={(e) => setConvJpy(e.target.value)}
              placeholder="输入日元金额"
              className="tnum w-full rounded-xl border border-[#DCD6C8] bg-[#FAF9F5] py-2 pr-12 pl-3 text-[16px] font-semibold text-[#1A1916] focus:border-[#264673] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[12px] font-medium text-[#5E5A51]">
              JPY
            </span>
          </div>
          <div className="tnum min-w-[118px] rounded-xl bg-[#264673]/[0.07] px-3 py-2 text-right">
            <div className="text-[11px] text-[#5E5A51]">折合人民币</div>
            <div className="text-[15px] font-semibold text-[#264673]">{formatCny(convCnyVal)}</div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between text-[11.5px]">
          {convJpyNum >= 5500 ? (
            <span className="font-medium text-[#266041]">
              已满 5,500 JPY 免税门槛（约退税 {formatJpy(convJpyNum * 0.0909)}）
            </span>
          ) : (
            <span className="text-[#5E5A51]">
              距含税 5,500 JPY 免税门槛还差 <strong className="tnum">{formatJpy(taxFreeGap)}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={() => setConvJpy('5500')}
            className="text-[#264673] underline-offset-2 hover:underline"
          >
            试算免税线
          </button>
        </div>
      </section>

      {/* Scope Switcher + Summary + AA Settlement */}
      <section className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-3 rounded-xl bg-[#EFECE4] p-1 text-[12px] font-medium">
            {(
              [
                ['all', '全部账目'],
                ['local', '当地消费'],
                ['prepaid', '行前已付'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScopeFilter(k)}
                className={`rounded-lg py-1 transition ${
                  scopeFilter === k ? 'bg-white text-[#1A1916] shadow-xs' : 'text-[#5E5A51]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={openAddExpense}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#264673] px-3 py-2 text-[13px] font-medium text-white active:scale-95"
          >
            <Plus className="h-4 w-4" />
            记一笔
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#FAF9F5] p-3">
            <div className="text-[11.5px] text-[#5E5A51]">当前筛选合计（CNY）</div>
            <div className="tnum mt-0.5 text-[20px] font-bold text-[#1A1916]">
              {formatCny(summary.totalCny)}
            </div>
            <div className="tnum mt-0.5 text-[11.5px] text-[#5E5A51]">
              约 {formatJpy(summary.totalJpy)}
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF9F5] p-3">
            <div className="text-[11.5px] text-[#5E5A51]">付款分工 & AA 结算</div>
            <div className="tnum mt-1 space-y-0.5 text-[12px] text-[#1A1916]">
              <div>东东垫付：{formatCny(summary.paidDongCny)}</div>
              <div>知怡垫付：{formatCny(summary.paidZhiyiCny)}</div>
              <div className="text-[#5E5A51]">共同账户：{formatCny(summary.paidSharedCny)}</div>
            </div>
          </div>
        </div>

        <div className="mt-2.5 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2 text-[12.5px]">
          {Math.abs(summary.aaDiff) < 1 ? (
            <span className="text-[#266041]">东东与知怡个人垫付已基本持平</span>
          ) : summary.aaDiff > 0 ? (
            <span className="text-[#1A1916]">
              个人垫付 AA 差额：知怡需转给东东{' '}
              <strong className="tnum text-[#264673]">{formatCny(summary.aaDiff)}</strong>
            </span>
          ) : (
            <span className="text-[#1A1916]">
              个人垫付 AA 差额：东东需转给知怡{' '}
              <strong className="tnum text-[#264673]">{formatCny(-summary.aaDiff)}</strong>
            </span>
          )}
        </div>

        {summary.byCat.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {summary.byCat.map(([cat, cny]) => (
              <span
                key={cat}
                className="tnum rounded-lg bg-[#F6F4EE] px-2 py-1 text-[11.5px] text-[#5E5A51]"
              >
                {cat} {formatCny(cny)}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Expense List */}
      <section className="space-y-2">
        {filteredExpenses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#D6D0C2] bg-white/70 p-6 text-center text-[13px] text-[#5E5A51]">
            当前分类下暂无账目，点右上角「+ 记一笔」即可记录。
          </div>
        )}

        {filteredExpenses.map((rec) => {
          const p = rec.payload;
          const cny = toCny(p.amount, p.currency);
          return (
            <div
              key={rec.id}
              onClick={() => {
                if (editMode) {
                  setEditingExp({ id: rec.id, sortOrder: rec.sort_order, form: { ...p } });
                }
              }}
              className={`flex items-start justify-between gap-3 rounded-2xl border bg-white p-3.5 ${
                editMode ? 'cursor-pointer border-[#264673]/35' : 'border-[#E5E0D5]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[11px] font-medium text-[#5E5A51]">
                    {p.category}
                  </span>
                  <span className="rounded bg-[#F6F4EE] px-1.5 py-0.5 text-[11px] text-[#5E5A51]">
                    {p.scope === 'prepaid' ? '行前已付' : '当地消费'}
                  </span>
                  <span className="text-[11.5px] font-medium text-[#264673]">{p.payer}付</span>
                  <span className="tnum text-[11px] text-[#8A8478]">{p.spentOn.slice(5)}</span>
                </div>
                <p className="mt-1 text-[14.5px] font-medium text-[#1A1916]">{p.title}</p>
                {p.note && <p className="mt-0.5 text-[12px] text-[#5E5A51]">{p.note}</p>}
              </div>

              <div className="shrink-0 text-right">
                <div className="tnum text-[14.5px] font-semibold text-[#1A1916]">
                  {p.currency === 'JPY' ? formatJpy(p.amount) : formatCny(p.amount)}
                </div>
                {p.currency === 'JPY' && (
                  <div className="tnum text-[11.5px] text-[#5E5A51]">≈ {formatCny(cny)}</div>
                )}
                {editMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingExp({ id: rec.id, sortOrder: rec.sort_order, form: { ...p } });
                    }}
                    className="mt-1 inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#264673]"
                  >
                    <Edit3 className="h-3 w-3" />
                    编辑
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Add / Edit Expense Sheet */}
      <BottomSheet
        open={Boolean(editingExp)}
        onClose={() => setEditingExp(null)}
        title={editingExp?.id ? '编辑账目' : '记一笔'}
        subtitle="支持 JPY / CNY 双币种，自动按当前汇率折算"
        footer={
          editingExp && (
            <div className="flex items-center gap-2">
              {editingExp.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await softDeleteRecord(editingExp.id!);
                    setEditingExp(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#B23226]/30 bg-white px-3 py-2.5 text-[13px] font-medium text-[#B23226]"
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </button>
              )}
              <button
                type="submit"
                form="expense-edit-form"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
              >
                <Receipt className="h-4 w-4" />
                保存账目
              </button>
            </div>
          )
        }
      >
        {editingExp && (
          <form id="expense-edit-form" onSubmit={handleSaveExpense} className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">项目名称</label>
              <input
                required
                value={editingExp.form.title}
                onChange={(e) =>
                  setEditingExp({
                    ...editingExp,
                    form: { ...editingExp.form, title: e.target.value },
                  })
                }
                placeholder="如：午餐烤肉 / 缆车门票"
                className="input-base"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">金额</label>
                <input
                  required
                  type="number"
                  step="any"
                  min="0.01"
                  value={editingExp.form.amount || ''}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, amount: Number(e.target.value) },
                    })
                  }
                  placeholder="输入数字"
                  className="input-base tnum"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">币种</label>
                <select
                  value={editingExp.form.currency}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, currency: e.target.value as ExpenseCurrency },
                    })
                  }
                  className="input-base"
                >
                  <option value="JPY">JPY</option>
                  <option value="CNY">CNY</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">付款人</label>
                <select
                  value={editingExp.form.payer}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, payer: e.target.value as PayerTag },
                    })
                  }
                  className="input-base"
                >
                  <option value="东东">东东</option>
                  <option value="知怡">知怡</option>
                  <option value="共同">共同</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">分类</label>
                <select
                  value={editingExp.form.category}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, category: e.target.value },
                    })
                  }
                  className="input-base"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">归属</label>
                <select
                  value={editingExp.form.scope}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, scope: e.target.value as ExpenseScope },
                    })
                  }
                  className="input-base"
                >
                  <option value="local">当地消费</option>
                  <option value="prepaid">行前已付</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">日期</label>
                <input
                  type="date"
                  value={editingExp.form.spentOn}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, spentOn: e.target.value },
                    })
                  }
                  className="input-base tnum"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">备注</label>
                <input
                  value={editingExp.form.note || ''}
                  onChange={(e) =>
                    setEditingExp({
                      ...editingExp,
                      form: { ...editingExp.form, note: e.target.value },
                    })
                  }
                  placeholder="选填"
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
