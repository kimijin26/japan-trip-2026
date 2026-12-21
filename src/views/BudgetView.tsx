import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Edit3, Plus, Receipt, Trash2 } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { annotateJpyText, formatJpy, formatJpyWithRmb, formatRmb, generateId } from '../lib/maps';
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
    let localJpy = 0;
    let prepaidJpy = 0;
    let paidDongJpy = 0;
    let paidDongCny = 0;
    let paidZhiyiJpy = 0;
    let paidZhiyiCny = 0;
    let paidSharedJpy = 0;
    let paidSharedCny = 0;
    const byCat: Record<string, { jpy: number; cny: number }> = {};

    for (const r of expenses) {
      const p = r.payload;
      const cny = toCny(p.amount, p.currency);
      const jpy = toJpy(p.amount, p.currency);
      if (p.scope === 'prepaid') prepaidJpy += jpy;
      else localJpy += jpy;

      if (scopeFilter === 'all' || p.scope === scopeFilter) {
        totalCny += cny;
        totalJpy += jpy;
        if (p.payer === '东东') {
          paidDongJpy += jpy;
          paidDongCny += cny;
        } else if (p.payer === '知怡') {
          paidZhiyiJpy += jpy;
          paidZhiyiCny += cny;
        } else {
          paidSharedJpy += jpy;
          paidSharedCny += cny;
        }
        const cur = byCat[p.category] || { jpy: 0, cny: 0 };
        byCat[p.category] = { jpy: cur.jpy + jpy, cny: cur.cny + cny };
      }
    }

    // AA settlement between individual payers (shared pool counts as already split 50/50)
    const aaDiffJpy = (paidDongJpy - paidZhiyiJpy) / 2;
    const aaDiffCny = (paidDongCny - paidZhiyiCny) / 2;

    return {
      totalCny,
      totalJpy,
      localJpy,
      prepaidJpy,
      paidDongJpy,
      paidDongCny,
      paidZhiyiJpy,
      paidZhiyiCny,
      paidSharedJpy,
      paidSharedCny,
      aaDiffJpy,
      aaDiffCny,
      byCat: Object.entries(byCat).sort((a, b) => b[1].jpy - a[1].jpy),
    };
  }, [expenses, scopeFilter, meta.jpyRate]);

  const convJpyNum = Number(convJpy) || 0;
  const convCnyVal = convJpyNum * meta.jpyRate;
  const taxFreeGap = Math.max(0, 5500 - convJpyNum);

  const handleSaveRate = async () => {
    const parsed = Number(rateDraft);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
      showToast('请输入有效汇率（如 0.0416）', 'warn');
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
    showToast(`已将汇率更新为 100 JPY ≈ ${(parsed * 100).toFixed(2)} RMB`, 'success');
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
      {/* Compact JPY <-> RMB Live Converter + 5,500 JPY Tax-Free Indicator */}
      <section className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-[#1A1916]">
            <ArrowLeftRight className="h-4 w-4 text-[#264673]" aria-hidden="true" />
            <span>JPY ⇄ RMB 换算</span>
          </div>
          {!rateEditing ? (
            <button
              type="button"
              onClick={() => {
                setRateDraft(String(meta.jpyRate));
                setRateEditing(true);
              }}
              className="tnum min-h-[30px] shrink-0 whitespace-nowrap rounded-full bg-[#F6F4EE] px-2.5 py-1 text-[11.5px] font-medium text-[#5E5A51] active:bg-[#EFECE4]"
            >
              100 JPY≈{(meta.jpyRate * 100).toFixed(2)} RMB · 改
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <input
                type="number"
                step="0.0001"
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
          <div className="tnum min-w-[122px] rounded-xl bg-[#264673]/[0.07] px-3 py-2 text-right">
            <div className="text-[11px] text-[#5E5A51]">折合人民币</div>
            <div className="text-[15px] font-semibold text-[#264673]">{formatRmb(convCnyVal)}</div>
          </div>
        </div>

        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          {[
            ['1000', '1,000'],
            ['3000', '3,000'],
            ['5500', '5,500 免税线'],
            ['10000', '10,000'],
            ['20000', '20,000'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setConvJpy(val)}
              className={`tnum min-h-[30px] shrink-0 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors ${
                convJpy === val
                  ? 'border-[#264673] bg-[#264673] text-white'
                  : 'border-[#E5E0D5] bg-[#FAF9F5] text-[#5E5A51] active:bg-[#EFECE4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px]">
          {convJpyNum >= 5500 ? (
            <span className="font-medium text-[#266041]">
              已满 {formatJpyWithRmb(5500, meta.jpyRate)} 免税门槛（约退税 {formatJpyWithRmb(convJpyNum * 0.0909, meta.jpyRate)}）
            </span>
          ) : (
            <span className="text-[#5E5A51]">
              距含税 {formatJpyWithRmb(5500, meta.jpyRate)} 免税门槛还差{' '}
              <strong className="tnum">{formatJpyWithRmb(taxFreeGap, meta.jpyRate)}</strong>
            </span>
          )}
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

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl bg-[#FAF9F5] p-3">
            <div className="text-[11.5px] text-[#5E5A51]">当前筛选合计（日元为主）</div>
            <div className="tnum mt-0.5 text-[20px] font-bold text-[#1A1916]">
              {formatJpy(summary.totalJpy)}
            </div>
            <div className="tnum mt-0.5 text-[12px] font-medium text-[#264673]">
              约 {formatRmb(summary.totalCny)}
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF9F5] p-3">
            <div className="text-[11.5px] text-[#5E5A51]">付款分工 & AA 结算</div>
            <div className="tnum mt-1 space-y-0.5 text-[12px] text-[#1A1916]">
              <div>
                东东垫付：{formatJpy(summary.paidDongJpy)}（约 {formatRmb(summary.paidDongCny)}）
              </div>
              <div>
                知怡垫付：{formatJpy(summary.paidZhiyiJpy)}（约 {formatRmb(summary.paidZhiyiCny)}）
              </div>
              <div className="text-[#5E5A51]">
                共同账户：{formatJpy(summary.paidSharedJpy)}（约 {formatRmb(summary.paidSharedCny)}）
              </div>
            </div>
          </div>
        </div>

        <div className="mt-2.5 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2 text-[12.5px]">
          {Math.abs(summary.aaDiffCny) < 1 ? (
            <span className="text-[#266041]">东东与知怡个人垫付已基本持平</span>
          ) : summary.aaDiffCny > 0 ? (
            <span className="text-[#1A1916]">
              个人垫付 AA 差额：知怡需转给东东{' '}
              <strong className="tnum text-[#264673]">
                {formatJpy(summary.aaDiffJpy)}（约 {formatRmb(summary.aaDiffCny)}）
              </strong>
            </span>
          ) : (
            <span className="text-[#1A1916]">
              个人垫付 AA 差额：东东需转给知怡{' '}
              <strong className="tnum text-[#264673]">
                {formatJpy(-summary.aaDiffJpy)}（约 {formatRmb(-summary.aaDiffCny)}）
              </strong>
            </span>
          )}
        </div>

        {summary.byCat.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {summary.byCat.map(([cat, vals]) => (
              <span
                key={cat}
                className="tnum rounded-lg bg-[#F6F4EE] px-2 py-1 text-[11.5px] text-[#5E5A51]"
              >
                {cat} {formatJpy(vals.jpy)}（约 {formatRmb(vals.cny)}）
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
          const jpy = toJpy(p.amount, p.currency);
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
                {p.note && (
                  <p className="mt-0.5 text-[12px] text-[#5E5A51]">
                    {annotateJpyText(p.note, meta.jpyRate)}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <div className="tnum text-[14.5px] font-semibold text-[#1A1916]">
                  {formatJpy(jpy)}
                </div>
                <div className="tnum text-[11.5px] text-[#264673]">≈ {formatRmb(cny)}</div>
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
        subtitle="统一以日元（JPY）展示，并自动按当前汇率标注折合人民币（RMB）"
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
                  <option value="JPY">JPY（日元）</option>
                  <option value="CNY">RMB（人民币）</option>
                </select>
              </div>
            </div>

            {editingExp.form.amount > 0 && (
              <div className="tnum rounded-xl bg-[#264673]/[0.06] px-3 py-2 text-[12px] font-medium text-[#264673]">
                自动换算：
                {formatJpy(toJpy(editingExp.form.amount, editingExp.form.currency))}（约{' '}
                {formatRmb(toCny(editingExp.form.amount, editingExp.form.currency))}）
              </div>
            )}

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
