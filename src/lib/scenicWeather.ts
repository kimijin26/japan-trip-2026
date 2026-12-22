/**
 * Multi-model scenic visibility, sunlight & wind forecast engine.
 * Covers all weather-sensitive sightseeing highlights across the 10-day Japan trip:
 *   1. fuji       — Mt. Fuji North Slope (Lake Yamanaka / Kawaguchiko / Shimoyoshida)
 *   2. tokyoView  — Tokyo High-Rise Observation Decks (Roppongi Hills 53F / Skytree sunset)
 *   3. toya       — Lake Toya & Mt. Yotei ("Ezo Fuji") / Windsor 625m Summit
 *   4. hakodate   — Mt. Hakodate 334m Million-Dollar Night View, Ropeway Wind & Hachiman-zaka
 *
 * Combines 3 authoritative meteorological models via Open-Meteo:
 *   1. JMA Seamless (Japan Meteorological Agency: 5km MSM + GSM, up to 11 days)
 *   2. ECMWF IFS 0.25° (European Centre, up to 15 days — highest medium-range skill)
 *   3. NOAA GFS Seamless (US Global Forecast System, up to 16 days — independent cross-check)
 *
 * Auto-refreshes once every JST calendar day (and whenever cached data > 3 hours old).
 */

export type ScenicSpotId = 'fuji' | 'tokyoView' | 'toya' | 'hakodate';

export interface ScenicLink {
  label: string;
  url: string;
  variant: 'primary' | 'camera' | 'secondary';
}

export interface ScenicSlotDef {
  hour: string;       // e.g. "06:00"
  name: string;       // e.g. "清晨逆富士"
  weight: number;
}

export interface ScenicSpotConfig {
  id: ScenicSpotId;
  shortName: string;
  title: string;
  locationLabel: string;
  scoreLabel: string;
  lat: number;
  lon: number;
  keyDates: Array<{ date: string; badge?: string }>;
  coreDate: string;
  cloudWeights: { low: number; mid: number; high: number };
  slots: ScenicSlotDef[];
  links: ScenicLink[];
}

export const SCENIC_SPOT_ORDER: ScenicSpotId[] = ['fuji', 'tokyoView', 'toya', 'hakodate'];

export const SCENIC_SPOTS: Record<ScenicSpotId, ScenicSpotConfig> = {
  fuji: {
    id: 'fuji',
    shortName: '富士山',
    title: '富士山见山指数 · 每日自动监测',
    locationLabel: '富士山北麓（山中湖 · 河口湖 · 富士吉田）',
    scoreLabel: '综合见山指数',
    lat: 35.425,
    lon: 138.868,
    keyDates: [
      { date: '2026-12-29' },
      { date: '2026-12-30', badge: '主日' },
      { date: '2026-12-31' },
    ],
    coreDate: '2026-12-30',
    cloudWeights: { low: 0.58, mid: 0.34, high: 0.08 },
    slots: [
      { hour: '06:00', name: '清晨逆富士', weight: 0.28 },
      { hour: '09:00', name: '山中湖上午', weight: 0.32 },
      { hour: '12:00', name: '下吉田正午', weight: 0.24 },
      { hour: '15:00', name: '河口湖下午', weight: 0.16 },
    ],
    links: [
      { label: 'fuji-san.info 富士见预报', url: 'https://fuji-san.info/', variant: 'primary' },
      { label: '河口湖/山中湖实时监控', url: 'https://fujiyama.tv/', variant: 'camera' },
      {
        label: 'JMA 山梨官网',
        url: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=190000',
        variant: 'secondary',
      },
    ],
  },
  tokyoView: {
    id: 'tokyoView',
    shortName: '东京展望',
    title: '东京高空展望 · 夕阳与晴朗监测',
    locationLabel: '六本木展望台 53F / 晴空塔 / 东京都心',
    scoreLabel: '夕阳远眺指数',
    lat: 35.6605,
    lon: 139.7292,
    keyDates: [
      { date: '2026-12-31' },
      { date: '2027-01-01', badge: '元旦' },
      { date: '2027-01-02' },
    ],
    coreDate: '2027-01-01',
    cloudWeights: { low: 0.52, mid: 0.34, high: 0.14 },
    slots: [
      { hour: '10:00', name: '上午阳光', weight: 0.18 },
      { hour: '13:00', name: '午后晴朗', weight: 0.22 },
      { hour: '16:00', name: '日落黄金窗', weight: 0.38 },
      { hour: '18:00', name: '东京塔夜景', weight: 0.22 },
    ],
    links: [
      { label: '六本木展望台官网', url: 'https://tcv.roppongihills.com/jp/', variant: 'primary' },
      { label: '东京晴空塔官网', url: 'https://www.tokyo-skytree.jp/', variant: 'camera' },
      {
        label: 'JMA 东京官网',
        url: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=130000',
        variant: 'secondary',
      },
    ],
  },
  toya: {
    id: 'toya',
    shortName: '洞爷湖',
    title: '洞爷湖 & 羊蹄山 · 每日自动监测',
    locationLabel: '温莎山顶（海拔625m）· 洞爷湖温泉 · 羊蹄山',
    scoreLabel: '湖山能见度',
    lat: 42.6,
    lon: 140.81,
    keyDates: [
      { date: '2027-01-04', badge: '抵达' },
      { date: '2027-01-05', badge: '清晨' },
      { date: '2027-01-06' },
    ],
    coreDate: '2027-01-04',
    // Low clouds & snowfall easily engulf the 625m Windsor summit & hide Mt. Yotei
    cloudWeights: { low: 0.68, mid: 0.25, high: 0.07 },
    slots: [
      { hour: '07:00', name: '温莎清晨雪景', weight: 0.34 },
      { hour: '10:00', name: '羊蹄山阳光', weight: 0.24 },
      { hour: '14:00', name: '温泉街抵达', weight: 0.24 },
      { hour: '17:00', name: '灯光隧道夜', weight: 0.18 },
    ],
    links: [
      { label: '洞爷湖观光协会 & 实时景', url: 'https://www.laketoya.com/', variant: 'camera' },
      {
        label: 'JMA 胆振(洞爷湖)',
        url: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=015000',
        variant: 'secondary',
      },
    ],
  },
  hakodate: {
    id: 'hakodate',
    shortName: '函馆山',
    title: '函馆山百万夜景 & 缆车风速监测',
    locationLabel: '函馆山山顶（334m）· 八幡坂 · 渔火通海岸',
    scoreLabel: '夜景晴朗指数',
    lat: 41.7592,
    lon: 140.7037,
    keyDates: [
      { date: '2027-01-05', badge: '夜景' },
      { date: '2027-01-06', badge: '八幡坂' },
      { date: '2027-01-07' },
    ],
    coreDate: '2027-01-05',
    // 334m coastal peak: low fog/snow clouds matter most for million-dollar night view
    cloudWeights: { low: 0.72, mid: 0.22, high: 0.06 },
    slots: [
      { hour: '10:00', name: '八幡坂阳光', weight: 0.16 },
      { hour: '14:00', name: '渔火通海景', weight: 0.18 },
      { hour: '16:00', name: '日落蓝调窗', weight: 0.34 },
      { hour: '18:00', name: '百万夜景核心', weight: 0.32 },
    ],
    links: [
      { label: '函馆山缆车运行 & 实时监控', url: 'https://334.co.jp/', variant: 'primary' },
      {
        label: 'JMA 渡岛(函馆)',
        url: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=017000',
        variant: 'secondary',
      },
    ],
  },
};

export interface ScenicTimeSlot {
  hourLabel: string;
  slotName: string;
  score: number;      // 1–10 visibility/sunlight score
  tempC: number;
  lowCloud: number;   // 0–100%
  midCloud: number;   // 0–100%
  highCloud: number;  // 0–100%
  windKmh: number;
  gustKmh: number;
  weatherCode: number;
}

export interface ScenicDayForecast {
  date: string;
  shortDate: string;
  compositeScore: number; // 1–10
  jmaScore: number | null;
  ecmwfScore: number | null;
  gfsScore: number | null;
  jmaOutOfRange: boolean;
  confidenceLabel: string;
  confidenceLevel: 'high' | 'medium' | 'low';
  verdict: string;
  minC: number;
  maxC: number;
  insightTitle: string;
  insightText: string;
  insightTone: 'good' | 'warn' | 'alert';
  slots: ScenicTimeSlot[];
}

export interface ScenicForecastBundle {
  spotId: ScenicSpotId;
  fetchedAt: number;
  fetchedJstDate: string;
  fetchedJstTime: string;
  locationLabel: string;
  days: ScenicDayForecast[];
  modelsLoaded: string[];
}

export type ScenicForecastMap = Partial<Record<ScenicSpotId, ScenicForecastBundle>>;

interface ModelHourlyData {
  time: string[];
  temperature_2m?: Array<number | null>;
  weather_code?: Array<number | null>;
  cloud_cover_low?: Array<number | null>;
  cloud_cover_mid?: Array<number | null>;
  cloud_cover_high?: Array<number | null>;
  wind_speed_10m?: Array<number | null>;
  wind_gusts_10m?: Array<number | null>;
}

const CACHE_KEY = 'jp_trip_scenic_visibility_v2';
const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // Refresh at least every JST day or every 3 hours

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

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function calcHourVisibilityScore(
  low: number,
  mid: number,
  high: number,
  weatherCode: number,
  weights: { low: number; mid: number; high: number }
): number {
  const effectiveObstruction = weights.low * low + weights.mid * mid + weights.high * high;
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

function verdictForSpot(spotId: ScenicSpotId, score: number): string {
  if (spotId === 'fuji') {
    if (score >= 9) return '极清澈 · 大概率见全山';
    if (score >= 7) return '能见度较好 · 有望清晰见山';
    if (score >= 5) return '局部多云 · 把握清晨窗口';
    return '云雾偏厚 · 见山概率较低';
  }
  if (spotId === 'tokyoView') {
    if (score >= 8) return '晴朗通透 · 绝佳日落与远眺';
    if (score >= 6) return '多云见阳 · 高空视野尚可';
    if (score >= 4) return '云层偏厚 · 夕阳远眺一般';
    return '阴雨能见度低 · 优先室内逛';
  }
  if (spotId === 'toya') {
    if (score >= 8) return '澄澈少云 · 洞爷湖与羊蹄山极清';
    if (score >= 6) return '视野良好 · 可见湖景与雪山';
    if (score >= 4) return '多云间雪 · 山顶偶有云雾遮挡';
    return '低云降雪偏多 · 山顶易白茫茫';
  }
  // hakodate
  if (score >= 8) return '通透无雾 · 百万夜景清晰度极佳';
  if (score >= 6) return '能见度不错 · 适合上山看日落夜景';
  if (score >= 4) return '局地云雪 · 把握日落前后间隙';
  return '雪雾偏重 · 上山前务必看实时监控';
}

function buildSpotInsight(
  spotId: ScenicSpotId,
  slots: ScenicTimeSlot[]
): { title: string; text: string; tone: 'good' | 'warn' | 'alert' } {
  if (spotId === 'fuji') {
    const morningWinds = slots
      .filter((s) => s.hourLabel === '06:00' || s.hourLabel === '09:00')
      .map((s) => s.windKmh);
    const wind = Math.round(avg(morningWinds) * 10) / 10;
    if (wind <= 7) {
      return {
        title: '山中湖清晨逆富士',
        text: `微风 ${wind} km/h · 极易出逆富士镜面倒影`,
        tone: 'good',
      };
    }
    if (wind <= 14) {
      return {
        title: '山中湖清晨逆富士',
        text: `轻风 ${wind} km/h · 湖面偶有波纹`,
        tone: 'good',
      };
    }
    return {
      title: '山中湖清晨逆富士',
      text: `风力 ${wind} km/h · 湖面起浪难出镜面倒影`,
      tone: 'warn',
    };
  }

  if (spotId === 'tokyoView') {
    const sunsetSlot = slots.find((s) => s.hourLabel === '16:00') || slots[slots.length - 1];
    if (!sunsetSlot) {
      return { title: '展望台建议', text: '暂缺日落时段数据', tone: 'warn' };
    }
    if (sunsetSlot.score >= 8) {
      return {
        title: '16:38 日落 & 远眺',
        text: `16:00 低云仅 ${sunsetSlot.lowCloud}% · 强烈推荐上六本木53F或晴空塔看晚霞`,
        tone: 'good',
      };
    }
    if (sunsetSlot.score >= 5) {
      return {
        title: '16:38 日落 & 远眺',
        text: `16:00 低云 ${sunsetSlot.lowCloud}% · 东京夜景清晰，远眺富士山看运气`,
        tone: 'warn',
      };
    }
    return {
      title: '16:38 日落 & 远眺',
      text: `16:00 云雾较厚（低云 ${sunsetSlot.lowCloud}%）· 建议优先美术馆/逛街`,
      tone: 'alert',
    };
  }

  if (spotId === 'toya') {
    const morningSlot = slots.find((s) => s.hourLabel === '07:00') || slots[0];
    const maxWind = Math.round(Math.max(...slots.map((s) => s.windKmh)));
    const hasSnow = slots.some((s) => s.weatherCode >= 71 && s.weatherCode <= 86);
    if (morningSlot && morningSlot.lowCloud <= 35 && !hasSnow) {
      return {
        title: '温莎625m山顶 & 羊蹄山',
        text: `清晨低云 ${morningSlot.lowCloud}% · 极易看清洞爷湖全景与「虾夷富士」羊蹄山`,
        tone: 'good',
      };
    }
    if (hasSnow || maxWind >= 28) {
      return {
        title: '温莎山顶雪雾/路况',
        text: `${hasSnow ? '预报有降雪' : '山顶风大'}（阵风前风速约 ${maxWind} km/h）· 盘山路注意预留班车/打车时间`,
        tone: 'alert',
      };
    }
    return {
      title: '温莎625m山顶视野',
      text: `清晨低云约 ${morningSlot?.lowCloud ?? 50}% · 洞爷湖可看，羊蹄山顶可能半隐云中`,
      tone: 'warn',
    };
  }

  // hakodate: wind gust ropeway closure warning during 16:00-18:00 core night-view window
  const eveningSlots = slots.filter((s) => s.hourLabel === '16:00' || s.hourLabel === '18:00');
  const sample = eveningSlots.length ? eveningSlots : slots;
  const peakWindKmh = Math.max(...sample.map((s) => s.windKmh));
  const peakGustKmh = Math.max(...sample.map((s) => s.gustKmh || s.windKmh));
  const windMs = Math.round((peakWindKmh / 3.6) * 10) / 10;
  const gustMs = Math.round((peakGustKmh / 3.6) * 10) / 10;
  const hasSnow = sample.some((s) => s.weatherCode >= 71 && s.weatherCode <= 86);

  if (gustMs >= 16 || windMs >= 12) {
    return {
      title: '函馆山缆车风速预警',
      text: `傍晚风速 ${windMs} m/s（阵风 ${gustMs} m/s）· 强风停运风险高！上山前必看 334.co.jp`,
      tone: 'alert',
    };
  }
  if (gustMs >= 11 || windMs >= 8 || hasSnow) {
    return {
      title: '函馆山缆车与体感',
      text: `傍晚风速 ${windMs} m/s（阵风 ${gustMs} m/s）${hasSnow ? '且有雪' : ''} · 体感极冷注意防风，临行核对缆车状态`,
      tone: 'warn',
    };
  }
  return {
    title: '函馆山缆车风速',
    text: `傍晚风速仅 ${windMs} m/s（阵风 ${gustMs} m/s）· 缆车运行稳妥，山顶拍照不糊`,
    tone: 'good',
  };
}

function extractHourSample(
  hourly: ModelHourlyData | undefined,
  date: string,
  hourStr: string,
  cloudWeights: { low: number; mid: number; high: number }
) {
  if (!hourly?.time) return null;
  const key = `${date}T${hourStr}`;
  const idx = hourly.time.indexOf(key);
  if (idx === -1) return null;
  const low = hourly.cloud_cover_low?.[idx];
  const mid = hourly.cloud_cover_mid?.[idx];
  const high = hourly.cloud_cover_high?.[idx];
  const temp = hourly.temperature_2m?.[idx];
  const wind = hourly.wind_speed_10m?.[idx];
  const gust = hourly.wind_gusts_10m?.[idx];
  const code = hourly.weather_code?.[idx] ?? 0;

  if (low == null && mid == null && high == null) return null;

  const l = low ?? 0;
  const m = mid ?? 0;
  const h = high ?? 0;
  return {
    score: calcHourVisibilityScore(l, m, h, code, cloudWeights),
    tempC: temp ?? 0,
    low: l,
    mid: m,
    high: h,
    wind: wind ?? 0,
    gust: gust ?? wind ?? 0,
    weatherCode: code,
  };
}

export function loadCachedScenicForecasts(): ScenicForecastMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ScenicForecastMap;
  } catch {
    return {};
  }
}

export function needsDailyScenicRefresh(cached: ScenicForecastBundle | undefined | null): boolean {
  if (!cached) return true;
  const now = Date.now();
  const todayJst = getJstDateParts(now).date;
  if (cached.fetchedJstDate !== todayJst) return true;
  return now - cached.fetchedAt >= CACHE_TTL_MS;
}

export function needsAnyDailyScenicRefresh(map: ScenicForecastMap): boolean {
  return SCENIC_SPOT_ORDER.some((id) => needsDailyScenicRefresh(map[id]));
}

export async function fetchScenicForecast(
  spotId: ScenicSpotId,
  force = false
): Promise<ScenicForecastBundle | null> {
  const allCached = loadCachedScenicForecasts();
  const cached = allCached[spotId];
  if (!force && !needsDailyScenicRefresh(cached)) {
    return cached || null;
  }

  const cfg = SCENIC_SPOTS[spotId];
  const baseParams =
    `latitude=${cfg.lat}&longitude=${cfg.lon}` +
    `&hourly=temperature_2m,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_gusts_10m` +
    `&timezone=Asia%2FTokyo`;

  const endpoints = [
    {
      key: 'jma',
      label: 'JMA 日本气象厅',
      url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=jma_seamless&forecast_days=11`,
    },
    {
      key: 'ecmwf',
      label: 'ECMWF 欧洲中心',
      url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=ecmwf_ifs025&forecast_days=15`,
    },
    {
      key: 'gfs',
      label: 'GFS 美国气象',
      url: `https://api.open-meteo.com/v1/forecast?${baseParams}&models=gfs_seamless&forecast_days=16`,
    },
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
    return cached || null;
  }

  const dateSet = new Set<string>();
  for (const data of Object.values(loaded)) {
    if (!data?.time) continue;
    for (const t of data.time) {
      dateSet.add(t.slice(0, 10));
    }
  }
  const sortedDates = Array.from(dateSet).sort().slice(0, 16);

  const now = Date.now();
  const jstNow = getJstDateParts(now);

  const days: ScenicDayForecast[] = [];
  for (const date of sortedDates) {
    const dayDiff = Math.round(
      (new Date(`${date}T00:00:00+09:00`).getTime() -
        new Date(`${jstNow.date}T00:00:00+09:00`).getTime()) /
        86400000
    );

    const weights =
      dayDiff <= 3
        ? { jma: 0.5, ecmwf: 0.35, gfs: 0.15 }
        : { jma: 0.35, ecmwf: 0.45, gfs: 0.2 };

    const slots: ScenicTimeSlot[] = [];
    const jmaSlotScores: number[] = [];
    const ecmwfSlotScores: number[] = [];
    const gfsSlotScores: number[] = [];
    const dayTemps: number[] = [];

    for (const slotDef of cfg.slots) {
      const sJma = extractHourSample(loaded.jma, date, slotDef.hour, cfg.cloudWeights);
      const sEcmwf = extractHourSample(loaded.ecmwf, date, slotDef.hour, cfg.cloudWeights);
      const sGfs = extractHourSample(loaded.gfs, date, slotDef.hour, cfg.cloudWeights);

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

      // For gusts, prefer models that actually publish wind_gusts_10m (ECMWF/GFS)
      const gustSamples = [sEcmwf, sGfs, sJma].filter(
        (s): s is NonNullable<typeof sJma> => Boolean(s)
      );
      const peakGust = Math.max(...gustSamples.map((s) => s.gust));

      const slotScore = clamp(Math.round(blend((s) => s.score)), 1, 10);
      const tempC = Math.round(blend((s) => s.tempC));
      const windKmh = Math.round(blend((s) => s.wind) * 10) / 10;
      const weatherCode = (sJma || sEcmwf || sGfs)!.weatherCode;

      dayTemps.push(tempC);

      slots.push({
        hourLabel: slotDef.hour,
        slotName: slotDef.name,
        score: slotScore,
        tempC,
        lowCloud: Math.round(blend((s) => s.low)),
        midCloud: Math.round(blend((s) => s.mid)),
        highCloud: Math.round(blend((s) => s.high)),
        windKmh,
        gustKmh: Math.round(peakGust * 10) / 10,
        weatherCode,
      });
    }

    if (slots.length === 0) continue;

    const weightedSlotAvg = (arr: number[]) => {
      if (arr.length === 0) return null;
      let num = 0;
      let den = 0;
      arr.forEach((v, idx) => {
        const w = cfg.slots[idx]?.weight ?? 0.25;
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
      confidenceLabel = '远期单模型参考 · 临近自动加准';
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

    const insight = buildSpotInsight(spotId, slots);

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
      jmaOutOfRange: jmaScore === null && dayDiff >= 11,
      confidenceLabel,
      confidenceLevel,
      verdict: verdictForSpot(spotId, compositeScore),
      minC: allDayTemps.length ? Math.round(Math.min(...allDayTemps)) : Math.min(...dayTemps),
      maxC: allDayTemps.length ? Math.round(Math.max(...allDayTemps)) : Math.max(...dayTemps),
      insightTitle: insight.title,
      insightText: insight.text,
      insightTone: insight.tone,
      slots,
    });
  }

  const bundle: ScenicForecastBundle = {
    spotId,
    fetchedAt: now,
    fetchedJstDate: jstNow.date,
    fetchedJstTime: jstNow.time,
    locationLabel: cfg.locationLabel,
    days,
    modelsLoaded,
  };

  try {
    const latestAll = loadCachedScenicForecasts();
    latestAll[spotId] = bundle;
    localStorage.setItem(CACHE_KEY, JSON.stringify(latestAll));
  } catch {
    // Ignore storage quota errors
  }

  return bundle;
}

export async function fetchAllScenicForecasts(force = false): Promise<ScenicForecastMap> {
  const results = await Promise.all(
    SCENIC_SPOT_ORDER.map(async (id) => [id, await fetchScenicForecast(id, force)] as const)
  );
  const map: ScenicForecastMap = {};
  for (const [id, bundle] of results) {
    if (bundle) map[id] = bundle;
  }
  return map;
}
