import type { WeatherCityId } from '../types/trip';

export interface CityWeatherConfig {
  id: WeatherCityId;
  name: string;
  jpName: string;
  lat: number;
  lon: number;
  jmaUrl: string;
}

export const WEATHER_CITIES: Record<WeatherCityId, CityWeatherConfig> = {
  fuji: {
    id: 'fuji',
    name: '富士吉田',
    jpName: '富士吉田市',
    lat: 35.4875,
    lon: 138.8078,
    jmaUrl: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=190000',
  },
  tokyo: {
    id: 'tokyo',
    name: '东京',
    jpName: '東京都',
    lat: 35.6895,
    lon: 139.6917,
    jmaUrl: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=130000',
  },
  sapporo: {
    id: 'sapporo',
    name: '札幌',
    jpName: '札幌市',
    lat: 43.0618,
    lon: 141.3545,
    jmaUrl: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=016000',
  },
  toya: {
    id: 'toya',
    name: '洞爷湖',
    jpName: '洞爺湖町',
    lat: 42.5647,
    lon: 140.8247,
    jmaUrl: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=015000',
  },
  hakodate: {
    id: 'hakodate',
    name: '函馆',
    jpName: '函館市',
    lat: 41.7687,
    lon: 140.7288,
    jmaUrl: 'https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=017000',
  },
};

export interface DailyForecast {
  date: string;
  minC: number;
  maxC: number;
  code: number;
  precipProb: number;
}

export interface CityWeatherData {
  id: WeatherCityId;
  currentTempC: number;
  currentCode: number;
  daily: DailyForecast[];
  fetchedAt: number;
}

const CACHE_KEY = 'jp_trip_weather_cache_v1';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export function weatherCodeLabel(code: number): { label: string; badge: string } {
  if (code === 0) return { label: '晴朗', badge: '晴' };
  if (code <= 3) return { label: '多云', badge: '云' };
  if (code === 45 || code === 48) return { label: '有雾', badge: '雾' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: '有雨', badge: '雨' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: '降雪', badge: '雪' };
  if (code >= 95) return { label: '雷雨', badge: '雷' };
  return { label: '阴天', badge: '阴' };
}

export function loadCachedWeather(): Partial<Record<WeatherCityId, CityWeatherData>> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<WeatherCityId, CityWeatherData>>;
  } catch {
    return {};
  }
}

export async function fetchAllCitiesWeather(force = false): Promise<Partial<Record<WeatherCityId, CityWeatherData>>> {
  const cached = loadCachedWeather();
  const now = Date.now();
  const entries = Object.values(WEATHER_CITIES);

  const results: Partial<Record<WeatherCityId, CityWeatherData>> = { ...cached };

  await Promise.all(
    entries.map(async (city) => {
      const existing = cached[city.id];
      if (!force && existing && now - existing.fetchedAt < CACHE_TTL_MS) {
        return;
      }
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
          `&current=temperature_2m,weather_code` +
          `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
          `&timezone=Asia%2FTokyo&forecast_days=16`;
        const resp = await fetch(url);
        if (!resp.ok) return;
        const json = await resp.json();
        const daily: DailyForecast[] = (json.daily?.time || []).map((date: string, i: number) => ({
          date,
          minC: Math.round(json.daily.temperature_2m_min[i]),
          maxC: Math.round(json.daily.temperature_2m_max[i]),
          code: json.daily.weather_code[i],
          precipProb: json.daily.precipitation_probability_max?.[i] ?? 0,
        }));
        results[city.id] = {
          id: city.id,
          currentTempC: Math.round(json.current?.temperature_2m ?? 0),
          currentCode: json.current?.weather_code ?? 0,
          daily,
          fetchedAt: now,
        };
      } catch {
        // Offline or network issue: keep cached data silently
      }
    })
  );

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(results));
  } catch {
    // Ignore storage quota errors
  }

  return results;
}
