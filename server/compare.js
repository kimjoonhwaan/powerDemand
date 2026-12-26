import { fetchItems, todayKst, toGen } from './kpx.js';
import { pastTemps, todayTemps } from './weather.js';

/** 어제, 전주 같은 요일, 전년 같은 요일(52주 전) */
export const OFFSETS = [1, 7, 364];

export const daysBefore = (date, n) =>
  new Date(Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8) - n))
    .toISOString().slice(0, 10).replaceAll('-', '');

async function weather(load) {
  try {
    return { items: await load(), error: null };
  } catch (err) {
    console.error(`[weather] ${err.message}`);
    const error = err.code === '30' ? '기상청 API 활용신청이 필요합니다' : '기온을 조회하지 못했습니다';
    return { items: [], error };
  }
}

/** 원별 발전량 합계는 현재수요와 같아서, 과거 수요로 쓴다. */
async function pastDemand(db, date) {
  if (db.countDay('gen', date) < 280) db.save('gen', (await fetchItems('gen', 300, date)).map(toGen));
  return db.byDate('gen', date).map((r) => ({ time: r.time, demand: r.total }));
}

export async function compare(db, offset) {
  const supply = db.latestDay('supply');
  const date = supply.length ? supply[0].time.slice(0, 8) : todayKst();
  const baseDate = daysBefore(date, offset);
  const lastHour = date === todayKst() ? new Date(Date.now() + 9 * 3600000).getUTCHours() : 23;

  const [demand, todayTemp, baseTemp] = await Promise.all([
    pastDemand(db, baseDate),
    weather(() => todayTemps(db, date, lastHour)),
    weather(() => pastTemps(db, baseDate)),
  ]);
  return {
    today: { date, demand: supply.map((r) => ({ time: r.time, demand: r.currPwrTot })), temps: todayTemp },
    base: { date: baseDate, demand, temps: baseTemp },
  };
}
