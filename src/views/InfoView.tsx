import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  CarTaxiFront,
  Check,
  Copy,
  Download,
  Edit3,
  Hotel,
  Languages,
  Lock,
  MapPin,
  Navigation,
  Plane,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { StatusBadge } from '../components/StatusBadge';
import type { TaxiCardTarget } from '../components/TaxiCardModal';
import { annotateJpyText, buildMapsUrl, copyToClipboard, formatRelativeTime } from '../lib/maps';
import { useTrip } from '../lib/tripStore';
import type {
  FlightPayload,
  ShoppingPayload,
  StayPayload,
  TransportPayload,
  Traveler,
  TripRecord,
} from '../types/trip';

interface InfoViewProps {
  onOpenTaxi: (target: TaxiCardTarget) => void;
  onOpenInstallGuide?: () => void;
}

interface JpPhrase {
  title: string;
  jp: string;
  romaji: string;
  cn: string;
}

const JP_PHRASES: JpPhrase[] = [
  {
    title: '不太懂日语',
    jp: 'すみません、日本語があまりわかりません。翻訳アプリを使ってもいいですか？',
    romaji: 'Sumimasen, nihongo ga amari wakarimasen.',
    cn: '不好意思，我不太懂日语，可以用翻译软件吗？',
  },
  {
    title: '酒店提前寄存行李',
    jp: 'チェックイン前ですが、荷物を預かっていただけますか？',
    romaji: 'Chekkuin mae desu ga, nimotsu wo azukatte itadakemasu ka?',
    cn: '还没到入住时间，可以先寄存行李吗？',
  },
  {
    title: '我们有预约（2位）',
    jp: '予約しています。2名です。',
    romaji: 'Yoyaku shite imasu. Ni-mei desu.',
    cn: '我们有预约，2位。',
  },
  {
    title: '询问退税 Tax-Free',
    jp: '免税（Tax-Free）の手続きはできますか？',
    romaji: 'Menzei (Tax-Free) no tetsuzuki wa dekimasu ka?',
    cn: '请问这里可以办理免税吗？',
  },
  {
    title: '刷卡 / 买单',
    jp: 'お会計お願いします。クレジットカードは使えますか？',
    romaji: 'Okaikei onegaishimasu. Kurejitto kado wa tsukaemasu ka?',
    cn: '麻烦买单，请问可以刷信用卡吗？',
  },
  {
    title: '温泉私汤 / 接驳车确认',
    jp: '帰りの送迎バス（17:30頃）を予約したいです。貸切風呂の空きはありますか？',
    romaji: 'Kaeri no sogeibasu wo yoyaku shitai desu. Kashikiri-buro no aki wa arimasu ka?',
    cn: '想预约约 17:30 的返程接驳车，顺便问下私汤现在有空位吗？',
  },
];

export const InfoView: React.FC<InfoViewProps> = ({ onOpenTaxi, onOpenInstallGuide }) => {
  const {
    activeRecords,
    deletedRecords,
    records,
    meta,
    traveler,
    setTraveler,
    editMode,
    isCloudMode,
    syncState,
    lastSyncedAt,
    refreshFromCloud,
    upsertRecord,
    restoreRecord,
    purgeRecord,
    lockOut,
    resetLocalDemoData,
    showToast,
  } = useTrip();

  const [editingStay, setEditingStay] = useState<TripRecord<StayPayload> | null>(null);
  const [activePhrase, setActivePhrase] = useState<JpPhrase | null>(null);
  const [showBin, setShowBin] = useState(false);

  const flights = useMemo(
    () => activeRecords.filter((r) => r.kind === 'flight') as TripRecord<FlightPayload>[],
    [activeRecords]
  );
  const stays = useMemo(
    () => activeRecords.filter((r) => r.kind === 'stay') as TripRecord<StayPayload>[],
    [activeRecords]
  );
  const transports = useMemo(
    () => activeRecords.filter((r) => r.kind === 'transport') as TripRecord<TransportPayload>[],
    [activeRecords]
  );
  const shoppings = useMemo(
    () => activeRecords.filter((r) => r.kind === 'shopping') as TripRecord<ShoppingPayload>[],
    [activeRecords]
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), records }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `japan-trip-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出完整行程备份 JSON', 'success');
  };

  const jumpSections = [
    { id: 'info-flights', label: '航班' },
    { id: 'info-stays', label: '住宿' },
    { id: 'info-transports', label: '城际交通' },
    { id: 'info-transit-tips', label: '防迷路' },
    { id: 'info-shopping', label: '购物免税' },
    { id: 'info-phrases', label: '日文沟通卡' },
    { id: 'info-settings', label: '设置' },
  ];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-5">
      {/* Quick Jump Anchor Bar */}
      <div className="sticky top-[54px] z-20 -mx-4 border-b border-[#E5E0D5] bg-[#F6F4EE]/95 px-4 py-2 backdrop-blur-md">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {jumpSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="min-h-[34px] shrink-0 rounded-full border border-[#E5E0D5] bg-white px-3 py-1 text-[12px] font-medium text-[#1A1916] transition-colors active:border-[#264673] active:bg-[#264673] active:text-white"
            >
              {sec.label}
            </button>
          ))}
        </div>
      </div>

      {/* Recent Updates Digest (Post-Dec 16 synced) */}
      {meta.recentUpdates && meta.recentUpdates.length > 0 && (
        <section className="rounded-2xl border border-[#264673]/25 bg-[#264673]/[0.04] p-3.5">
          <h2 className="text-[13.5px] font-semibold text-[#264673]">近期最新同步变更</h2>
          <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-[#2C2A25]">
            {meta.recentUpdates.map((u, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="tnum shrink-0 font-medium text-[#264673]">{u.date.slice(5)}</span>
                <span>{annotateJpyText(u.item, meta.jpyRate)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 1. Flights */}
      <section id="info-flights" className="scroll-mt-[106px] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Plane className="h-4 w-4 text-[#264673]" />
          <h2 className="text-[15px] font-semibold text-[#1A1916]">航班速查（{flights.length} 段）</h2>
        </div>
        <div className="space-y-2">
          {flights.map((rec) => {
            const f = rec.payload;
            return (
              <div key={rec.id} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <span className="tnum text-[14px] font-bold text-[#264673]">{f.flightNo}</span>
                  <span className="tnum text-[12px] font-medium text-[#5E5A51]">{f.date}</span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-[14.5px] font-semibold text-[#1A1916]">{f.route}</span>
                  <span className="tnum text-[15px] font-semibold text-[#1A1916]">
                    {f.departTime} → {f.arriveTime}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#5E5A51]">
                  {f.departTerminal} → {f.arriveTerminal}
                </p>
                {f.note && <p className="mt-1 text-[12px] text-[#4A463E]">{f.note}</p>}
                {f.alert && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#B23226]/25 bg-[#B23226]/[0.05] px-2.5 py-1.5 text-[12px] text-[#8F261C]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B23226]" />
                    <span>{f.alert}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Hotels & Fullscreen Taxi Cards */}
      <section id="info-stays" className="scroll-mt-[106px] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Hotel className="h-4 w-4 text-[#264673]" />
          <h2 className="text-[15px] font-semibold text-[#1A1916]">6 段住宿与大字打车卡</h2>
        </div>
        <div className="space-y-2">
          {stays.map((rec) => {
            const s = rec.payload;
            return (
              <div key={rec.id} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[11px] font-medium text-[#5E5A51]">
                        {s.city}
                      </span>
                      <span className="tnum text-[12px] font-medium text-[#264673]">{s.dates}</span>
                    </div>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#1A1916]">{s.name}</h3>
                    <p className="text-[12px] text-[#5E5A51]">
                      {s.jpName} · {s.romaji}
                    </p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>

                <div className="mt-2 space-y-1 text-[12.5px] text-[#36332D]">
                  <p>早餐：{s.breakfast}</p>
                  <p>{annotateJpyText(s.checkInNote, meta.jpyRate)}</p>
                  {s.accessNote && (
                    <p className="rounded-lg bg-[#A65E09]/[0.07] px-2.5 py-1.5 text-[12px] text-[#824906]">
                      {annotateJpyText(s.accessNote, meta.jpyRate)}
                    </p>
                  )}
                  <p className="text-[11.5px] text-[#6E695F]">{s.jpAddress}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTaxi({
                        cnName: s.name,
                        jpName: s.jpName,
                        romaji: s.romaji,
                        jpAddress: s.jpAddress,
                        mapsQuery: s.mapsQuery,
                      })
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1A1916] px-3 py-1.5 text-[12px] font-medium text-white active:opacity-90"
                  >
                    <CarTaxiFront className="h-3.5 w-3.5" aria-hidden="true" />
                    全屏打车卡
                  </button>
                  <a
                    href={buildMapsUrl(s.mapsQuery, `${s.jpName} ${s.jpAddress}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#264673]/10 px-3 py-1.5 text-[12px] font-medium text-[#264673] active:bg-[#264673]/18"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Google Maps
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(s.jpAddress);
                      showToast(ok ? '已复制日文地址' : '复制失败', ok ? 'success' : 'warn');
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E0D5] bg-[#FAF9F5] px-2.5 py-1.5 text-[12px] text-[#5E5A51] active:bg-[#EFECE4]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    复制地址
                  </button>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() => setEditingStay(rec)}
                      className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#264673] px-3 py-1.5 text-[12px] font-medium text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      补全/编辑
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Intercity Transport Bookings */}
      <section id="info-transports" className="scroll-mt-[106px] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Bus className="h-4 w-4 text-[#264673]" />
          <h2 className="text-[15px] font-semibold text-[#1A1916]">城际大巴 / 接驳车 / JR 凭证</h2>
        </div>
        <div className="divide-y divide-[#EFECE4] rounded-2xl border border-[#E5E0D5] bg-white">
          {transports.map((rec) => {
            const t = rec.payload;
            return (
              <div key={rec.id} className="p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="tnum text-[12px] font-semibold text-[#264673]">
                      {t.date} · {t.time}
                    </span>
                    <h3 className="mt-0.5 text-[14px] font-semibold text-[#1A1916]">{t.title}</h3>
                    <p className="text-[12px] text-[#5E5A51]">{t.route}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#4A463E]">{t.note}</p>
                {t.mapsQuery && (
                  <a
                    href={buildMapsUrl(t.mapsQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#264673]"
                  >
                    <MapPin className="h-3 w-3" />
                    导航至乘车点
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3.5. Tokyo Anti-Lost Quick Reference */}
      {meta.tokyoTransitTips && meta.tokyoTransitTips.length > 0 && (
        <section id="info-transit-tips" className="scroll-mt-[106px] space-y-2.5">
          <div className="flex items-center gap-1.5">
            <Navigation className="h-4 w-4 text-[#264673]" />
            <h2 className="text-[15px] font-semibold text-[#1A1916]">东京地铁与大站防迷路锦囊</h2>
          </div>
          <div className="space-y-2">
            {meta.tokyoTransitTips.map((tip, idx) => (
              <div key={idx} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
                <h3 className="text-[14px] font-semibold text-[#264673]">{tip.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#36332D]">{tip.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Shopping & Duty-Free Notes */}
      <section id="info-shopping" className="scroll-mt-[106px] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <ShoppingBag className="h-4 w-4 text-[#264673]" />
          <h2 className="text-[15px] font-semibold text-[#1A1916]">购物与免税备忘</h2>
        </div>
        <div className="space-y-2">
          {shoppings.map((rec) => {
            const s = rec.payload;
            return (
              <div key={rec.id} className="rounded-2xl border border-[#E5E0D5] bg-white p-3.5">
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      upsertRecord<ShoppingPayload>({
                        id: rec.id,
                        kind: 'shopping',
                        day_num: rec.day_num,
                        sort_order: rec.sort_order,
                        payload: { ...s, done: !s.done },
                      })
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      s.done ? 'border-[#266041] bg-[#266041] text-white' : 'border-[#CFC8B9] bg-[#FAF9F5]'
                    }`}
                  >
                    {s.done && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[11px] font-medium text-[#5E5A51]">
                        {s.category}
                      </span>
                      <span className="text-[11.5px] text-[#264673]">{s.cityHint}</span>
                    </div>
                    <h3 className={`mt-1 text-[14px] font-semibold ${s.done ? 'text-[#8A8478] line-through' : 'text-[#1A1916]'}`}>
                      {s.title}
                    </h3>
                    {s.priceText && (
                      <p className="tnum mt-0.5 text-[12px] font-medium text-[#1A1916]">
                        {annotateJpyText(s.priceText, meta.jpyRate)}
                      </p>
                    )}
                    <p className="mt-1 text-[12px] text-[#5E5A51]">{annotateJpyText(s.note, meta.jpyRate)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Practical Japanese Communication Cards */}
      <section id="info-phrases" className="scroll-mt-[106px] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Languages className="h-4 w-4 text-[#264673]" />
          <h2 className="text-[15px] font-semibold text-[#1A1916]">极简日文沟通卡（点击全屏给店员看）</h2>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {JP_PHRASES.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => setActivePhrase(p)}
              className="rounded-xl border border-[#E5E0D5] bg-white p-3 text-left active:bg-[#FAF9F5]"
            >
              <div className="text-[13.5px] font-semibold text-[#1A1916]">{p.title}</div>
              <div className="mt-1 line-clamp-2 text-[11.5px] text-[#5E5A51]">{p.jp}</div>
            </button>
          ))}
        </div>
      </section>

      {/* 6. Sync, Identity, Recycle Bin & Backup */}
      <section id="info-settings" className="scroll-mt-[106px] space-y-3 rounded-2xl border border-[#E5E0D5] bg-white p-4">
        <h2 className="text-[14.5px] font-semibold text-[#1A1916]">协作设置与数据安全</h2>

        <div className="flex items-center justify-between text-[13px]">
          <span className="text-[#5E5A51]">当前操作身份</span>
          <div className="flex gap-1.5">
            {(['东东', '知怡'] as Traveler[]).map((who) => (
              <button
                key={who}
                type="button"
                onClick={() => setTraveler(who)}
                className={`rounded-lg px-3 py-1 text-[12.5px] font-medium ${
                  traveler === who ? 'bg-[#264673] text-white' : 'bg-[#F6F4EE] text-[#5E5A51]'
                }`}
              >
                {who}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[12.5px] text-[#5E5A51]">
          <span>同步状态</span>
          <span>
            {isCloudMode
              ? syncState === 'synced'
                ? `云端已同步${lastSyncedAt ? ` · ${formatRelativeTime(lastSyncedAt)}` : ''}`
                : syncState === 'offline'
                  ? '离线缓存模式（有网自动同步）'
                  : '同步中…'
              : '本地预览模式（未绑定云端）'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowBin(true)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] py-2.5 text-[13px] font-medium text-[#1A1916]"
          >
            <RotateCcw className="h-4 w-4 text-[#264673]" />
            回收站 ({deletedRecords.length})
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] py-2.5 text-[13px] font-medium text-[#1A1916]"
          >
            <Download className="h-4 w-4 text-[#264673]" />
            导出备份
          </button>
          {isCloudMode ? (
            <button
              type="button"
              onClick={refreshFromCloud}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] py-2.5 text-[13px] font-medium text-[#1A1916]"
            >
              <RefreshCw className="h-4 w-4 text-[#264673]" />
              手动同步云端
            </button>
          ) : (
            <button
              type="button"
              onClick={resetLocalDemoData}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] py-2.5 text-[13px] font-medium text-[#1A1916]"
            >
              <RefreshCw className="h-4 w-4 text-[#264673]" />
              重置初始数据
            </button>
          )}
          <button
            type="button"
            onClick={lockOut}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#B23226]/30 bg-white py-2.5 text-[13px] font-medium text-[#B23226]"
          >
            <Lock className="h-4 w-4" />
            重新上锁
          </button>
        </div>

        {onOpenInstallGuide && (
          <button
            type="button"
            onClick={onOpenInstallGuide}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#264673]/30 bg-[#264673]/[0.05] py-2.5 text-[13px] font-medium text-[#264673] active:bg-[#264673]/10"
          >
            <Smartphone className="h-4 w-4" />
            安装到 iPhone / 安卓桌面教程（全屏独立 App）
          </button>
        )}
      </section>

      {/* Edit Stay Bottom Sheet */}
      <BottomSheet
        open={Boolean(editingStay)}
        onClose={() => setEditingStay(null)}
        title="编辑住宿与门禁信息"
        subtitle="补齐入住名称、门禁或酒店信息后，双方立刻同步"
        footer={
          editingStay && (
            <button
              type="button"
              onClick={async () => {
                const s = editingStay.payload;
                await upsertRecord<StayPayload>({
                  id: editingStay.id,
                  kind: 'stay',
                  day_num: editingStay.day_num,
                  sort_order: editingStay.sort_order,
                  payload: {
                    ...s,
                    mapsQuery: s.mapsQuery.trim() || `${s.jpName} ${s.jpAddress}`.trim(),
                  },
                });
                showToast('已更新住宿信息', 'success');
                setEditingStay(null);
              }}
              className="w-full rounded-xl bg-[#264673] py-2.5 text-[14px] font-medium text-white"
            >
              保存住宿信息
            </button>
          )
        }
      >
        {editingStay && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">酒店/民宿名称</label>
              <input
                value={editingStay.payload.name}
                onChange={(e) =>
                  setEditingStay({
                    ...editingStay,
                    payload: { ...editingStay.payload, name: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">预订状态</label>
                <select
                  value={editingStay.payload.status}
                  onChange={(e) =>
                    setEditingStay({
                      ...editingStay,
                      payload: {
                        ...editingStay.payload,
                        status: e.target.value as StayPayload['status'],
                      },
                    })
                  }
                  className="input-base"
                >
                  <option value="已订">已订</option>
                  <option value="待补信息">待补信息</option>
                  <option value="未订">未订</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">早餐</label>
                <input
                  value={editingStay.payload.breakfast}
                  onChange={(e) =>
                    setEditingStay({
                      ...editingStay,
                      payload: { ...editingStay.payload, breakfast: e.target.value },
                    })
                  }
                  className="input-base"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">日文官方名</label>
              <input
                value={editingStay.payload.jpName}
                onChange={(e) =>
                  setEditingStay({
                    ...editingStay,
                    payload: { ...editingStay.payload, jpName: e.target.value },
                  })
                }
                className="input-base"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">日文精确地址</label>
              <input
                value={editingStay.payload.jpAddress}
                onChange={(e) =>
                  setEditingStay({
                    ...editingStay,
                    payload: {
                      ...editingStay.payload,
                      jpAddress: e.target.value,
                      mapsQuery: `${editingStay.payload.jpName} ${e.target.value}`.trim(),
                    },
                  })
                }
                className="input-base"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#5E5A51]">
                门禁密码 / 入住重要说明
              </label>
              <textarea
                rows={3}
                value={editingStay.payload.accessNote || ''}
                onChange={(e) =>
                  setEditingStay({
                    ...editingStay,
                    payload: { ...editingStay.payload, accessNote: e.target.value },
                  })
                }
                placeholder="如：大门密码、钥匙盒位置、晚餐预约时间等"
                className="input-base"
              />
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Recycle Bin Sheet */}
      <BottomSheet
        open={showBin}
        onClose={() => setShowBin(false)}
        title="回收站"
        subtitle="误删的行程、餐厅、清单和账目都可一键恢复"
      >
        {deletedRecords.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[#5E5A51]">回收站是空的</p>
        ) : (
          <div className="space-y-2">
            {deletedRecords.map((rec) => {
              const p = rec.payload as { title?: string; name?: string; label?: string };
              const title = p.title || p.name || p.label || rec.id;
              return (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E0D5] bg-[#FAF9F5] p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-[#1A1916]">{title}</p>
                    <p className="text-[11.5px] text-[#5E5A51]">
                      由 {rec.updated_by} 删除于 {formatRelativeTime(rec.deleted_at || rec.updated_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => restoreRecord(rec.id)}
                      className="rounded-lg bg-[#266041] px-2.5 py-1 text-[12px] font-medium text-white"
                    >
                      恢复
                    </button>
                    <button
                      type="button"
                      onClick={() => purgeRecord(rec.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#B23226]/30 text-[#B23226]"
                      aria-label="彻底删除"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Fullscreen JP Phrase Modal */}
      {activePhrase && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#1A1916] px-6 py-8 text-white"
          onClick={() => setActivePhrase(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-white/20 px-3 py-1 text-[13px] text-white/80">
              {activePhrase.title}
            </span>
            <button
              type="button"
              onClick={() => setActivePhrase(null)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
              aria-label="关闭"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="my-auto space-y-5" onClick={(e) => e.stopPropagation()}>
            <p className="text-[30px] font-bold leading-snug sm:text-[36px]">{activePhrase.jp}</p>
            <p className="text-[15px] text-white/65">{activePhrase.romaji}</p>
            <p className="rounded-xl bg-white/10 p-3.5 text-[15px] text-white/90">
              中文意思：{activePhrase.cn}
            </p>
          </div>
          <p className="pb-safe text-center text-[12px] text-white/50">点击屏幕空白处关闭</p>
        </div>
      )}
    </div>
  );
};
