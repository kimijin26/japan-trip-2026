/**
 * Multi-model Mount Fuji visibility & weather forecast engine.
 * Combines 3 authoritative meteorological models via Open-Meteo for Mt. Fuji North Slope
 * (Lake Yamanaka / Kawaguchiko / Fujiyoshida, 35.425°N, 138.868°E):
 *   1. JMA Seamless (Japan Meteorological Agency: 5km MSM meso-scale + GSM)
 *   2. ECMWF IFS 0.25° (European Centre — highest 3–10 day medium-range skill)
 *   3. NOAA GFS Seamless (US Global Forecast System — independent cross-check)
 *
 * Auto-refreshes once every JST calendar day (and whenever cached data > 3 hours old).
 */

export const FUJI_LINKS = {
  fujisanInfo: 'https://fuji-san.info/',
  liveCamera: 'https://fujiyama.tv/',
  jmaYamanashi: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=190000',
} as const;

export interface FujiTimeSlot {
  hourLabel: string;   // e.g. "06:00"
  slotName: string;    // e.g. "清晨逆富士"
  score: number;       // 1–10 visibility score
  tempC: number;
  lowCloud: number;    // 0–100% (blocks peak directly)
  midCloud: number;    // 0–100% (caps 3,776m summit)
  highCloud: number;   // 0–100% (above peak)
  windKmh: number;
}

export interface FujiDayForecast {
  date: string;        // YYYY-MM-DD
  shortDate: string;   // MM/DD
  compositeScore: number; // 1–10
  jmaScore: number | null;
  ecmwfScore: number | null;
  gfsScore: number | null;
  confidenceLabel: string;
  confidenceLevel: 'high' | 'medium' | 'low';
  verdict: string;
  minC: number;
  maxC: number;
  morningWindKmh: number;
  reflectionLabel: string;
  reflectionGood: boolean;
  slots: FujiTimeSlot[];
}

export interface FujiForecastBundle {
  fetchedAt: number;
  fetchedJstDate: string; // YYYY-MM-DD in Asia/Tokyo
  fetchedJstTime: string; // HH:mm in Asia/Tokyo
  locationLabel: string;
  days: FujiDayForecast[];
  modelsLoaded: string[];
}

interface ModelHourlyData {
  time: string[];
  temperature_2m?: Array<number | null>;
  weather_code?: Array<number | null>;
  cloud_cover_low?: Array<number | null>;
  cloud_cover_mid?: Array<number | null>;
  cloud_cover_high?: Array<number | null>;
  wind_speed_10m?: Array<number | null>;
}

const CACHE_KEY = 'jp_trip_fuji_visibility_v1';
const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // Refresh at most every 3 hours or on new JST day

const FUJI_LAT = 35.425;
const FUJI_LON = 138.868;

const TARGET_SLOTS = [
  { hour: '06:00', name: '清晨逆富士' },
  { hour: '09:00', name: '山中湖上午' },
  { hour: '12:00', name: '下吉田正午' },
  { hour: '15:00', name: '河口湖下午' },
] as const;

export function getJstDateParts(ts = Date.now()): { date: string; time: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(ts));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Computes a 1–10 visibility score for a single hour on Mt. Fuji (3,776m):
 * - Low clouds (0–2km) obscure the lower/mid flanks directly (weight 0.58)
 * - Mid clouds (2–6km) cap the 3,776m summit directly (weight 0.34)
 * - High clouds (>6km) sit above the peak and mostly leave Fuji visible (weight 0.08)
 * - Active fog / rain / snow further reduces sightline transparency
 */
function calcHourVisibilityScore(
  low: number,
  mid: number,
  high: number,
  weatherCode: number
): number {
  const effectiveObstruction = 0.58 * low + 0.34 * mid + 0.08 * high;
  let score = 10 - (effectiveObstruction / 100) * 9;

  if (weatherCode === 45 || weatherCode === 48) {
    score -= 3.5;
  } else if (weatherCode >= 71 && weatherCode <= 86) {
    score -= 3.2;
  } else if (weatherCode >= 51 && weatherCode <= 67) {
    score -= 2.8;
  } else if (weatherCode >= 95) {
    score -= 4.5;
  }

  return clamp(Math.round(score), 1, 10);
}

function verdictFromScore(score: number): string {
  if (score >= 9) return '极清澈 · 大概率见全山';
  if (score >= 7) return '能见度较好 · 有望清晰见山';
  if (score >= 5) return '局部多云 · 把握清晨窗口';
  return '云雾偏厚 · 见山概率较低';
}

function reflectionVerdict(windKmh: number): { label: string; good: boolean } {
  if (windKmh <= 7) return { label: `微风 ${windKmh} km/h · 极易出逆富士镜面倒影`, good: true };
  if (windKmh <= 14) return { label: `轻风 ${windKmh} km/h · 湖面偶有波纹`, good: true };
  return { label: `风力 ${windKmh} km/h · 湖面起浪难出镜面倒影`, good: false };
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function extractHourSample(
  hourly: ModelHourlyData | undefined,
  date: string,
  hourStr: string
): {
  score: number;
  tempC: number;
  low: number;
  mid: number;
  high: number;
  wind: number;
} | null {
  if (!hourly?.time) return null;
  const key = `${date}T${hourStr}`;
  const idx = hourly.time.indexOf(key);
  if (idx === -1) return null;
  const low = hourly.cloud_cover_low?.[idx];
  const mid = hourly.cloud_cover_mid?.[idx];
  const high = hourly.cloud_cover_high?.[idx];
  const temp = hourly.temperature_2m?.[idx];
  const wind = hourly.wind_speed_10m?.[idx];
  const code = hourly.weather_code?.[idx] ?? 0;

  if (low == null && mid == null && high == null) return null;

  const l = low ?? 0;
  const m = mid ?? 0;
  const h = high ?? 0;
  return {
    score: calcHourVisibilityScore(l, m, h, code),
    tempC: temp ?? 0,
    low: l,
    mid: m,
    high: h,
    wind: wind ?? 0,
  };
}

export function loadCachedFujiForecast(): FujiForecastBundle | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FujiForecastBundle;
  } catch {
    return null;
  }
}

export function needsDailyFujiRefresh(cached: FujiForecastBundle | null): boolean {
  if (!cached) return true;
  const now = Date.now();
  const todayJst = getJstDateParts(now).date;
  if (cached.fetchedJstDate !== todayJst) return true;
  return now - cached.fetchedAt >= CACHE_TTL_MS;
}

export async function fetchFujiForecast(force = false): Promise<FujiForecastBundle | null> {
  const cached = loadCachedFujiForecast();
  if (!force && !needsDailyFujiRefresh(cached)) {
    return cached;
  }

  const baseParams =
    `latitude=${FUJI_LAT}&longitude=${FUJI_LON}` +
    `&hourly=temperature_2m,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m` +
    `&timezone=Asia%2FTokyo`;

  const endpoints = [
    { key: 'jma', label: 'JMA 日本气象厅', url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=jma_seamless&forecast_days=11` },
    { key: 'ecmwf', label: 'ECMWF 欧洲中心', url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=ecmwf_ifs025&forecast_days=12` },
    { key: 'gfs', label: 'GFS 美国气象', url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=gfs_seamless&forecast_days=14` },
  ] as const;

  const loaded: Partial<Record<'jma' | 'ecmwf' | 'gfs', ModelHourlyData>> = {};
  const modelsLoaded: string[] = [];

  await Promise.all(
    endpoints.map(async (ep) => {
      try {
        const resp = await fetch(ep.url);
        if (!resp.ok) return;
        const json = await resp.json();
        if (json?.hourly?.time?.length) {
          loaded[ep.key] = json.hourly as ModelHourlyData;
          modelsLoaded.push(ep.label);
        }
      } catch {
        // Ignore single-model transient error; fallback to other models
      }
    })
  );

  if (modelsLoaded.length === 0) {
    return cached;
  }

  // Collect union of available forecast dates (up to 12 days)
  const dateSet = new Set<string>();
  for (const data of Object.values(loaded)) {
    if (!data?.time) continue;
    for (const t of data.time) {
      dateSet.add(t.slice(0, 10));
    }
  }
  const sortedDates = Array.from(dateSet).sort().slice(0, 12);

  const now = Date.now();
  const jstNow = getJstDateParts(now);

  const days: FujiDayForecast[] = [];
  for (const date of sortedDates) {
    const dayDiff = Math.round(
      (new Date(`${date}T00:00:00+09:00`).getTime() -
        new Date(`${jstNow.date}T00:00:00+09:00`).getTime()) /
        86400000
    );

    // Near-term (<=3 days): trust JMA 5km MSM most; Medium-range (4+ days): trust ECMWF most
    const weights =
      dayDiff <= 3
        ? { jma: 0.5, ecmwf: 0.35, gfs: 0.15 }
        : { jma: 0.35, ecmwf: 0.45, gfs: 0.2 };

    const slots: FujiTimeSlot[] = [];
    const jmaSlotScores: number[] = [];
    const ecmwfSlotScores: number[] = [];
    const gfsSlotScores: number[] = [];
    const dayTemps: number[] = [];
    const morningWinds: number[] = [];

    for (const slotDef of TARGET_SLOTS) {
      const sJma = extractHourSample(loaded.jma, date, slotDef.hour);
      const sEcmwf = extractHourSample(loaded.ecmwf, date, slotDef.hour);
      const sGfs = extractHourSample(loaded.gfs, date, slotDef.hour);

      const available = [
        sJma ? { sample: sJma, w: weights.jma } : null,
        sEcmwf ? { sample: sEcmwf, w: weights.ecmwf } : null,
        sGfs ? { sample: sGfs, w: weights.gfs } : null,
      ].filter((x): x is { sample: NonNullable<typeof sJma>; w: number } => Boolean(x));

      if (available.length === 0) continue;

      if (sJma) jmaSlotScores.push(sJma.score);
      if (sEcmwf) ecmwfSlotScores.push(sEcmwf.score);
      if (sGfs) gfsSlotScores.push(sGfs.score);

      const wSum = available.reduce((acc, a) => acc + a.w, 0);
      const blend = (fn: (s: NonNullable<typeof sJma>) => number) =>
        available.reduce((acc, a) => acc + fn(a.sample) * a.w, 0) / wSum;

      const slotScore = clamp(Math.round(blend((s) => s.score)), 1, 10);
      const tempC = Math.round(blend((s) => s.tempC));
      const windKmh = Math.round(blend((s) => s.wind) * 10) / 10;

      dayTemps.push(tempC);
      if (slotDef.hour === '06:00' || slotDef.hour === '09:00') {
        morningWinds.push(windKmh);
      }

      slots.push({
        hourLabel: slotDef.hour,
        slotName: slotDef.name,
        score: slotScore,
        tempC,
        lowCloud: Math.round(blend((s) => s.low)),
        midCloud: Math.round(blend((s) => s.mid)),
        highCloud: Math.round(blend((s) => s.high)),
        windKmh,
      });
    }

    if (slots.length === 0) continue;

    // Emphasize key sightseeing hours (06:00, 09:00, 12:00 weighted slightly higher than 15:00)
    const slotWeights = [0.28, 0.32, 0.24, 0.16];
    const weightedSlotAvg = (arr: number[]) => {
      if (arr.length === 0) return null;
      let num = 0;
      let den = 0;
      arr.forEach((v, idx) => {
        const w = slotWeights[idx] ?? 0.25;
        num += v * w;
        den += w;
      });
      return clamp(Math.round(num / den), 1, 10);
    };

    const jmaScore = weightedSlotAvg(jmaSlotScores);
    const ecmwfScore = weightedSlotAvg(ecmwfSlotScores);
    const gfsScore = weightedSlotAvg(gfsSlotScores);
    const compositeScore = weightedSlotAvg(slots.map((s) => s.score)) ?? 5;

    const modelScores = [jmaScore, ecmwfScore, gfsScore].filter(
      (n): n is number => n !== null
    );
    const spread =
      modelScores.length >= 2
        ? Math.max(...modelScores) - Math.min(...modelScores)
        : 0;

    let confidenceLabel = '三模型高度一致';
    let confidenceLevel: 'high' | 'medium' | 'low' = 'high';
    if (modelScores.length < 2) {
      confidenceLabel = '单模型参考';
      confidenceLevel = 'medium';
    } else if (spread <= 1) {
      confidenceLabel = `${modelScores.length} 模型高度一致`;
      confidenceLevel = 'high';
    } else if (spread <= 3) {
      confidenceLabel = `${modelScores.length} 模型基本一致`;
      confidenceLevel = 'medium';
    } else {
      confidenceLabel = '模型仍有分歧 · 临近3天最准';
      confidenceLevel = 'low';
    }

    const morningWindKmh = Math.round(avg(morningWinds) * 10) / 10;
    const refl = reflectionVerdict(morningWindKmh);

    // Pull full-day min/max temps across all hours of that date
    const allDayTemps: number[] = [];
    for (const data of Object.values(loaded)) {
      if (!data?.time || !data.temperature_2m) continue;
      data.time.forEach((t, i) => {
        if (t.startsWith(date) && data.temperature_2m![i] != null) {
          allDayTemps.push(data.temperature_2m![i]!);
        }
      });
    }

    days.push({
      date,
      shortDate: date.slice(5).replace('-', '/'),
      compositeScore,
      jmaScore,
      ecmwfScore,
      gfsScore,
      confidenceLabel,
      confidenceLevel,
      verdict: verdictFromScore(compositeScore),
      minC: allDayTemps.length ? Math.round(Math.min(...allDayTemps)) : Math.min(...dayTemps),
      maxC: allDayTemps.length ? Math.round(Math.max(...allDayTemps)) : Math.max(...dayTemps),
      morningWindKmh,
      reflectionLabel: refl.label,
      reflectionGood: refl.good,
      slots,
    });
  }

  const bundle: FujiForecastBundle = {
    fetchedAt: now,
    fetchedJstDate: jstNow.date,
    fetchedJstTime: jstNow.time,
    locationLabel: '富士山北麓（山中湖 · 河口湖 · 富士吉田）',
    days,
    modelsLoaded,
  };

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }

  return bundle;
}
