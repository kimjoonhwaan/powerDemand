import { fetchSettlement } from './kpx.js';

export const MAX_DAYS = 92;
const CONCURRENCY = 4;
const LATEST_TTL_MS = 60 * 60 * 1000;

const FUEL_KEYS = {
  '원자력': 'nuclear', '유연탄': 'coal', '무연탄': 'coal', LNG: 'gas',
  '신재생·기타': 'renewable', '양수': 'pumped', '수력': 'hydro', '유전': 'oil',
};

/** 정산 행(1시간·1연료)을 { 연료: [24개 MWh] }로 묶는다. tradeNo는 01~24시. */
export function toDay(items) {
  const day = {};
  for (const item of items) {
    const key = FUEL_KEYS[item.fuelTpCd];
    if (!key) throw new Error(`알 수 없는 연료: ${item.fuelTpCd}`);
    day[key] ??= Array(24).fill(0);
    day[key][Number(item.tradeNo) - 1] += Number(item.amgo);
  }
  return day;
}

/** from~to(YYYYMMDD, 포함)의 날짜 목록 */
export function dateRange(from, to) {
  const parse = (d) => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
  const format = (t) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
  for (const d of [from, to]) {
    if (!/^\d{8}$/.test(d ?? '') || format(parse(d)) !== d) throw new RangeError('날짜 형식이 잘못되었습니다');
  }
  const count = (parse(to) - parse(from)) / 86400000 + 1;
  if (count < 1) throw new RangeError('시작일이 종료일보다 늦습니다');
  if (count > MAX_DAYS) throw new RangeError(`한 번에 ${MAX_DAYS}일까지 조회할 수 있습니다`);
  return Array.from({ length: count }, (_, i) => format(parse(from) + i * 86400000));
}

let latest = { date: null, at: 0 };

export async function latestDate() {
  if (latest.date && Date.now() - latest.at < LATEST_TTL_MS) return latest.date;
  // 날짜 없이 조회하면 최신 날짜부터 돌려준다.
  const [item] = await fetchSettlement({ numOfRows: 1 });
  if (!item) throw new Error('정산 데이터가 없습니다');
  latest = { date: item.tradeYmd, at: Date.now() };
  return latest.date;
}

/** DB에 없는 날짜만 API로 받아 저장한다. */
export async function loadRange(db, from, to) {
  const dates = dateRange(from, to);
  const found = new Map();
  const todo = [];
  for (const date of dates) {
    const cached = db.getSettlement(date);
    if (cached) found.set(date, cached);
    else todo.push(date);
  }
  const worker = async () => {
    for (let date = todo.shift(); date; date = todo.shift()) {
      try {
        const items = await fetchSettlement({ numOfRows: 300, tradeYmd: date });
        if (!items.length) continue;
        const day = toDay(items);
        db.saveSettlement(date, day);
        found.set(date, day);
      } catch (err) {
        console.error(`[settlement] ${date} 실패: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return {
    days: dates.filter((d) => found.has(d)).map((date) => ({ date, fuels: found.get(date) })),
    missing: dates.filter((d) => !found.has(d)),
  };
}
