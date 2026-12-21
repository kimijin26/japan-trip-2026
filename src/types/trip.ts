export type Traveler = '东东' | '知怡';
export type OwnerTag = '东东' | '知怡' | '共用';
export type PayerTag = '东东' | '知怡' | '共同';

export type RecordKind =
  | 'leg'
  | 'meal'
  | 'restaurant'
  | 'conflict'
  | 'checklist'
  | 'expense'
  | 'stay'
  | 'flight'
  | 'transport'
  | 'shopping'
  | 'meta';

export type LegCategory = 'transport' | 'sight' | 'food' | 'hotel' | 'shop' | 'activity';
export type LegStatus = 'planned' | 'booked' | 'tbd' | 'done' | 'skipped';

export interface LegPayload {
  time: string;            // e.g. "09:18" or "下午"
  title: string;           // Chinese main title
  jpName?: string;         // Official Japanese name
  romaji?: string;         // Romaji pronunciation
  jpAddress?: string;      // Verified Japanese postal/street address
  mapsQuery?: string;      // Exact verified Google Maps query
  originMapsQuery?: string;// Verified origin for point-to-point transit links
  transitSteps?: string[]; // Step-by-step station/exit/platform instructions
  category: LegCategory;
  status: LegStatus;
  duration?: string;       // e.g. "约1h40m"
  detail: string;          // Practical notes, rules, reminders
  alert?: string;          // Urgent warning shown highlighted on card
  priceText?: string;      // Always explicit JPY
  recommended?: string;    // Optional must-order dishes for food legs
  orderTip?: string;       // Optional ordering / tasting tip
  backupIds?: string[];    // Linked backup restaurant IDs shown inline on DaysView
}

export type MealStatus = '已订' | '已定首选' | '含早' | '待取号' | '待决抢位' | '待酒店代订' | '备选' | '待确认' | '未定' | '不吃';
export type MealSlotType = '早餐' | '午餐' | '甜品/咖啡' | '晚餐' | '夜宵';

export interface MealPayload {
  slot: MealSlotType;
  time?: string;
  title: string;
  jpName?: string;
  romaji?: string;
  jpAddress?: string;
  mapsQuery?: string;
  priceText?: string;
  status: MealStatus;
  note?: string;
  restaurantId?: string;
}

export type RestaurantCity = '富士山' | '东京' | '札幌' | '洞爷湖' | '函馆';

export interface RestaurantPayload {
  name: string;            // Chinese + clear title
  jpName: string;          // Official Japanese name
  romaji: string;          // Romaji
  city: RestaurantCity;
  area: string;            // e.g. "新宿西口", "すすきの"
  dayHint?: string;        // e.g. "12/31 12:30" or "1/1 备选"
  status: MealStatus;
  priceText: string;       // Always explicit JPY
  recommended?: string;    // Signature dishes separated by 、 or ,
  orderTip?: string;       // What's tasty & how to order tip
  hours?: string;
  closedDays?: string;
  access?: string;
  jpAddress: string;       // Verified Japanese address
  mapsQuery: string;       // Verified Google Maps query
  note?: string;
  sourceUrl?: string;      // Optional link from Xiaohongshu / Tabelog
}

export type ConflictSeverity = 'urgent' | 'high' | 'normal';

export interface ConflictPayload {
  title: string;
  dayHint: string;         // e.g. "12/21 11:00" or "Day 9 · 1/6"
  severity: ConflictSeverity;
  detail: string;
  options?: string[];
  resolved: boolean;
  resolution?: string;
}

export interface ChecklistPayload {
  category: string;
  label: string;
  owner: OwnerTag;
  done: boolean;
  note?: string;
}

export type ExpenseScope = 'local' | 'prepaid';
export type ExpenseCurrency = 'JPY' | 'CNY';

export interface ExpensePayload {
  title: string;
  category: string;        // 餐饮 | 交通 | 住宿 | 购物 | 门票体验 | 其他
  amount: number;
  currency: ExpenseCurrency;
  payer: PayerTag;
  scope: ExpenseScope;
  spentOn: string;         // YYYY-MM-DD
  note?: string;
}

export interface StayPayload {
  city: RestaurantCity;
  dates: string;           // e.g. "12/29 - 12/31 (2晚)"
  nights: number;
  name: string;
  jpName: string;
  romaji: string;
  jpAddress: string;
  mapsQuery: string;
  status: '已订' | '待补信息' | '未订';
  breakfast: string;
  checkInNote: string;
  accessNote?: string;     // Door code / reception note (editable)
}

export interface FlightPayload {
  date: string;
  dayNum: number;
  flightNo: string;
  route: string;
  departTime: string;
  arriveTime: string;
  departTerminal: string;
  arriveTerminal: string;
  note?: string;
  alert?: string;
}

export interface TransportPayload {
  date: string;
  dayNum: number;
  time: string;
  title: string;
  route: string;
  status: '已订' | '已确认' | '待取票';
  jpAddress?: string;
  mapsQuery?: string;
  note: string;
}

export interface ShoppingPayload {
  title: string;
  category: '相机' | '免税' | '伴手礼' | '药妆/日用' | '其他';
  cityHint: string;
  priceText?: string;
  done: boolean;
  note: string;
}

export interface MetaPayload {
  jpyRate: number;         // default 0.048
  budgetCny: number;       // optional target budget (0 = unset)
  tripTitle: string;
  tripSubtitle?: string;
  travelerA: string;
  travelerB: string;
  reservationSurname?: string;
  days?: DayHeaderMeta[];
  recentUpdates?: Array<{ date: string; item: string }>;
  tokyoTransitTips?: Array<{ title: string; detail: string }>;
}

export type AnyPayload =
  | LegPayload
  | MealPayload
  | RestaurantPayload
  | ConflictPayload
  | ChecklistPayload
  | ExpensePayload
  | StayPayload
  | FlightPayload
  | TransportPayload
  | ShoppingPayload
  | MetaPayload;

export interface TripRecord<T extends AnyPayload = AnyPayload> {
  id: string;
  kind: RecordKind;
  day_num: number | null;
  sort_order: number;
  payload: T;
  deleted_at: string | null;
  updated_by: string;
  updated_at: string;
}

export interface DayHeaderMeta {
  day: number;
  date: string;            // "2026-12-29"
  shortDate: string;       // "12/29"
  weekday: string;         // "周二"
  title: string;
  area: string;
  weatherCity: WeatherCityId;
  stayId?: string;
  summaryAlert?: string;
}

export type WeatherCityId = 'fuji' | 'tokyo' | 'sapporo' | 'toya' | 'hakodate';

export const FALLBACK_DAYS: DayHeaderMeta[] = Array.from({ length: 10 }, (_, idx) => ({
  day: idx + 1,
  date: '',
  shortDate: `D${idx + 1}`,
  weekday: '',
  title: `Day ${idx + 1}`,
  area: '',
  weatherCity: 'tokyo',
}));
