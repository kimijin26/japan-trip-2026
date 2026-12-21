import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isCloudConfigured, supabase, TRIP_AUTH_EMAIL } from './supabase';
import type { AnyPayload, MetaPayload, RecordKind, Traveler, TripRecord } from '../types/trip';

const STORAGE_RECORDS_KEY = 'jp26_trip_records_v3';
const STORAGE_PENDING_KEY = 'jp26_pending_ops_v1';
const STORAGE_TRAVELER_KEY = 'jp26_traveler_v1';
const STORAGE_LOCAL_UNLOCK_KEY = 'jp26_local_unlocked_v2';
const LOCAL_DEV_PASSCODE = import.meta.env.DEV ? '1226' : '';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'local' | 'error';

interface PendingOp {
  type: 'upsert' | 'purge';
  record?: TripRecord;
  id: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'warn';
}

interface TripContextValue {
  unlocked: boolean;
  authLoading: boolean;
  isCloudMode: boolean;
  traveler: Traveler;
  setTraveler: (t: Traveler) => void;
  editMode: boolean;
  setEditMode: (v: boolean) => void;
  syncState: SyncState;
  lastSyncedAt: string | null;
  pendingCount: number;
  records: TripRecord[];
  activeRecords: TripRecord[];
  deletedRecords: TripRecord[];
  meta: MetaPayload;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  unlock: (passcode: string, who: Traveler) => Promise<{ ok: boolean; error?: string }>;
  lockOut: () => Promise<void>;
  refreshFromCloud: () => Promise<void>;
  upsertRecord: <T extends AnyPayload>(
    record: Omit<TripRecord<T>, 'updated_by' | 'updated_at' | 'deleted_at'> & { deleted_at?: string | null }
  ) => Promise<void>;
  softDeleteRecord: (id: string) => Promise<void>;
  restoreRecord: (id: string) => Promise<void>;
  purgeRecord: (id: string) => Promise<void>;
  reorderSubset: (orderedIds: string[]) => Promise<void>;
  resetLocalDemoData: () => Promise<void>;
}

const DEFAULT_META: MetaPayload = {
  jpyRate: 0.0416,
  budgetCny: 0,
  tripTitle: '东东 & 知怡 · 日本跨年',
  travelerA: '东东',
  travelerB: '知怡',
  recentUpdates: [],
};

const TripContext = createContext<TripContextValue | null>(null);

function loadLocalRecords(): TripRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalRecords(records: TripRecord[]) {
  try {
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function loadPendingOps(): PendingOp[] {
  try {
    const raw = localStorage.getItem(STORAGE_PENDING_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PendingOp[];
  } catch {
    return [];
  }
}

function savePendingOps(ops: PendingOp[]) {
  try {
    localStorage.setItem(STORAGE_PENDING_KEY, JSON.stringify(ops));
  } catch {
    // Ignore
  }
}

export const TripProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [traveler, setTravelerState] = useState<Traveler>(() => {
    const saved = localStorage.getItem(STORAGE_TRAVELER_KEY);
    return saved === '知怡' ? '知怡' : '东东';
  });
  const [editMode, setEditMode] = useState(false);
  const [records, setRecords] = useState<TripRecord[]>(() => loadLocalRecords());
  const [syncState, setSyncState] = useState<SyncState>(
    isCloudConfigured ? (navigator.onLine ? 'syncing' : 'offline') : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<PendingOp[]>(() => loadPendingOps());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const travelerRef = useRef<Traveler>(traveler);
  travelerRef.current = traveler;

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const setTraveler = useCallback((who: Traveler) => {
    setTravelerState(who);
    localStorage.setItem(STORAGE_TRAVELER_KEY, who);
    showToast(`已切换当前身份为「${who}」`, 'success');
  }, [showToast]);

  const loadDevSeed = useCallback(async (forceReplace = false) => {
    if (!forceReplace) {
      const existing = loadLocalRecords();
      if (existing.length > 0) {
        setRecords(existing);
        return;
      }
    }
    try {
      const resp = await fetch('/__local-seed.json');
      if (!resp.ok) return;
      const json = await resp.json();
      if (Array.isArray(json.records)) {
        setRecords(json.records);
        saveLocalRecords(json.records);
      }
    } catch {
      // No local dev seed available
    }
  }, []);

  const flushPendingOps = useCallback(async (): Promise<boolean> => {
    if (!supabase || !navigator.onLine) return false;
    const ops = loadPendingOps();
    if (ops.length === 0) return true;

    const remaining: PendingOp[] = [];
    for (const op of ops) {
      if (op.type === 'upsert' && op.record) {
        const { error } = await supabase
          .from('trip_records')
          .upsert(op.record, { onConflict: 'id' });
        if (error) remaining.push(op);
      } else if (op.type === 'purge') {
        const { error } = await supabase
          .from('trip_records')
          .delete()
          .eq('id', op.id);
        if (error) remaining.push(op);
      }
    }
    savePendingOps(remaining);
    setPendingOps(remaining);
    return remaining.length === 0;
  }, []);

  const refreshFromCloud = useCallback(async () => {
    if (!supabase) {
      await loadDevSeed(false);
      setSyncState('local');
      return;
    }
    if (!navigator.onLine) {
      setSyncState('offline');
      return;
    }
    setSyncState('syncing');
    await flushPendingOps();
    const { data, error } = await supabase
      .from('trip_records')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      setSyncState('error');
      return;
    }
    const fetched = (data || []) as TripRecord[];
    setRecords(fetched);
    saveLocalRecords(fetched);
    setLastSyncedAt(new Date().toISOString());
    setSyncState('synced');
  }, [flushPendingOps, loadDevSeed]);

  // Initial auth check
  useEffect(() => {
    let active = true;
    async function init() {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data.session) {
          setUnlocked(true);
          setAuthLoading(false);
          await refreshFromCloud();
        } else {
          setUnlocked(false);
          setAuthLoading(false);
        }
      } else {
        const wasUnlocked = localStorage.getItem(STORAGE_LOCAL_UNLOCK_KEY) === '1';
        if (wasUnlocked) {
          setUnlocked(true);
          await loadDevSeed(false);
        }
        setSyncState('local');
        setAuthLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadDevSeed, refreshFromCloud]);

  // Realtime subscription + online/visibility sync
  useEffect(() => {
    if (!unlocked) return;

    const handleOnline = () => {
      if (supabase) {
        refreshFromCloud().then(() => showToast('网络已恢复，数据已同步', 'success'));
      }
    };
    const handleOffline = () => {
      if (supabase) {
        setSyncState('offline');
        showToast('当前离线，可正常查看缓存并离线编辑', 'warn');
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && supabase && navigator.onLine) {
        refreshFromCloud();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      channel = supabase
        .channel('trip_records_realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'trip_records' },
          (change) => {
            if (change.eventType === 'DELETE') {
              const oldId = (change.old as { id?: string })?.id;
              if (!oldId) return;
              setRecords((prev) => {
                const next = prev.filter((r) => r.id !== oldId);
                saveLocalRecords(next);
                return next;
              });
              return;
            }
            const incoming = change.new as TripRecord;
            if (!incoming?.id) return;
            setRecords((prev) => {
              const idx = prev.findIndex((r) => r.id === incoming.id);
              const next =
                idx >= 0
                  ? prev.map((r) => (r.id === incoming.id ? incoming : r))
                  : [...prev, incoming];
              saveLocalRecords(next);
              return next;
            });
            setLastSyncedAt(new Date().toISOString());
            if (incoming.updated_by && incoming.updated_by !== travelerRef.current) {
              const kindLabels: Record<RecordKind, string> = {
                leg: '行程',
                meal: '三餐',
                restaurant: '餐厅',
                conflict: '待拍板事项',
                checklist: '清单',
                expense: '记账',
                stay: '住宿',
                flight: '航班',
                transport: '交通',
                shopping: '购物清单',
                meta: '设置',
              };
              showToast(`${incoming.updated_by} 更新了${kindLabels[incoming.kind] || '内容'}`, 'info');
            }
          }
        )
        .subscribe();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [unlocked, refreshFromCloud, showToast]);

  const unlock = useCallback(
    async (passcode: string, who: Traveler): Promise<{ ok: boolean; error?: string }> => {
      const cleaned = passcode.trim();
      if (!cleaned) return { ok: false, error: '请输入共享口令' };

      setTravelerState(who);
      localStorage.setItem(STORAGE_TRAVELER_KEY, who);

      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email: TRIP_AUTH_EMAIL,
          password: `jp26-${cleaned}`,
        });
        if (error) {
          return { ok: false, error: '口令不正确，请重试' };
        }
        setUnlocked(true);
        await refreshFromCloud();
        return { ok: true };
      }

      // Local dev preview mode (when Supabase env vars are not yet connected)
      if (cleaned !== LOCAL_DEV_PASSCODE) {
        return { ok: false, error: '口令不正确，请重试' };
      }
      localStorage.setItem(STORAGE_LOCAL_UNLOCK_KEY, '1');
      setUnlocked(true);
      await loadDevSeed(false);
      setSyncState('local');
      return { ok: true };
    },
    [loadDevSeed, refreshFromCloud]
  );

  const lockOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(STORAGE_LOCAL_UNLOCK_KEY);
    localStorage.removeItem(STORAGE_RECORDS_KEY);
    setRecords([]);
    setUnlocked(false);
    setEditMode(false);
  }, []);

  const persistSingle = useCallback(
    async (op: PendingOp) => {
      if (!supabase) return;
      if (!navigator.onLine) {
        const nextOps = [...loadPendingOps().filter((o) => o.id !== op.id), op];
        savePendingOps(nextOps);
        setPendingOps(nextOps);
        setSyncState('offline');
        return;
      }
      setSyncState('syncing');
      if (op.type === 'upsert' && op.record) {
        const { error } = await supabase
          .from('trip_records')
          .upsert(op.record, { onConflict: 'id' });
        if (error) {
          const nextOps = [...loadPendingOps().filter((o) => o.id !== op.id), op];
          savePendingOps(nextOps);
          setPendingOps(nextOps);
          setSyncState('error');
          showToast('云端保存失败，已暂存本地等待重试', 'warn');
          return;
        }
      } else if (op.type === 'purge') {
        const { error } = await supabase.from('trip_records').delete().eq('id', op.id);
        if (error) {
          setSyncState('error');
          return;
        }
      }
      setLastSyncedAt(new Date().toISOString());
      setSyncState('synced');
    },
    [showToast]
  );

  const upsertRecord = useCallback(
    async <T extends AnyPayload>(
      partial: Omit<TripRecord<T>, 'updated_by' | 'updated_at' | 'deleted_at'> & {
        deleted_at?: string | null;
      }
    ) => {
      const full: TripRecord = {
        ...partial,
        deleted_at: partial.deleted_at ?? null,
        updated_by: travelerRef.current,
        updated_at: new Date().toISOString(),
      };
      setRecords((prev) => {
        const exists = prev.some((r) => r.id === full.id);
        const next = exists ? prev.map((r) => (r.id === full.id ? full : r)) : [...prev, full];
        saveLocalRecords(next);
        return next;
      });
      await persistSingle({ type: 'upsert', id: full.id, record: full });
    },
    [persistSingle]
  );

  const softDeleteRecord = useCallback(
    async (id: string) => {
      let target: TripRecord | undefined;
      setRecords((prev) => {
        const found = prev.find((r) => r.id === id);
        if (!found) return prev;
        target = {
          ...found,
          deleted_at: new Date().toISOString(),
          updated_by: travelerRef.current,
          updated_at: new Date().toISOString(),
        };
        const next = prev.map((r) => (r.id === id ? target! : r));
        saveLocalRecords(next);
        return next;
      });
      if (target) {
        showToast('已移入回收站（可在总览页恢复）', 'info');
        await persistSingle({ type: 'upsert', id, record: target });
      }
    },
    [persistSingle, showToast]
  );

  const restoreRecord = useCallback(
    async (id: string) => {
      let target: TripRecord | undefined;
      setRecords((prev) => {
        const found = prev.find((r) => r.id === id);
        if (!found) return prev;
        target = {
          ...found,
          deleted_at: null,
          updated_by: travelerRef.current,
          updated_at: new Date().toISOString(),
        };
        const next = prev.map((r) => (r.id === id ? target! : r));
        saveLocalRecords(next);
        return next;
      });
      if (target) {
        showToast('已恢复', 'success');
        await persistSingle({ type: 'upsert', id, record: target });
      }
    },
    [persistSingle, showToast]
  );

  const purgeRecord = useCallback(
    async (id: string) => {
      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveLocalRecords(next);
        return next;
      });
      showToast('已彻底删除', 'info');
      await persistSingle({ type: 'purge', id });
    },
    [persistSingle, showToast]
  );

  const reorderSubset = useCallback(
    async (orderedIds: string[]) => {
      const updates: TripRecord[] = [];
      const now = new Date().toISOString();
      setRecords((prev) => {
        const next = prev.map((r) => {
          const idx = orderedIds.indexOf(r.id);
          if (idx === -1) return r;
          const newOrder = (idx + 1) * 10;
          if (r.sort_order === newOrder) return r;
          const updated: TripRecord = {
            ...r,
            sort_order: newOrder,
            updated_by: travelerRef.current,
            updated_at: now,
          };
          updates.push(updated);
          return updated;
        });
        saveLocalRecords(next);
        return next;
      });
      for (const rec of updates) {
        await persistSingle({ type: 'upsert', id: rec.id, record: rec });
      }
    },
    [persistSingle]
  );

  const resetLocalDemoData = useCallback(async () => {
    if (supabase) return;
    await loadDevSeed(true);
    showToast('已重置为初始核验行程数据', 'success');
  }, [loadDevSeed, showToast]);

  const activeRecords = useMemo(
    () =>
      records
        .filter((r) => !r.deleted_at)
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)),
    [records]
  );

  const deletedRecords = useMemo(
    () =>
      records
        .filter((r) => Boolean(r.deleted_at))
        .sort((a, b) => (b.deleted_at || '').localeCompare(a.deleted_at || '')),
    [records]
  );

  const meta = useMemo<MetaPayload>(() => {
    const found = activeRecords.find((r) => r.kind === 'meta' && r.id === 'meta-settings');
    return found ? { ...DEFAULT_META, ...(found.payload as MetaPayload) } : DEFAULT_META;
  }, [activeRecords]);

  const value: TripContextValue = {
    unlocked,
    authLoading,
    isCloudMode: isCloudConfigured,
    traveler,
    setTraveler,
    editMode,
    setEditMode,
    syncState,
    lastSyncedAt,
    pendingCount: pendingOps.length,
    records,
    activeRecords,
    deletedRecords,
    meta,
    toast,
    showToast,
    unlock,
    lockOut,
    refreshFromCloud,
    upsertRecord,
    softDeleteRecord,
    restoreRecord,
    purgeRecord,
    reorderSubset,
    resetLocalDemoData,
  };

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
};

export function useTrip(): TripContextValue {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrip must be used inside TripProvider');
  return ctx;
}
