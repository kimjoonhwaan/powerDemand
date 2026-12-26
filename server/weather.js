// 기온(서울). 초단기실황은 최근 24시간만, ASOS 시간자료는 어제까지의 과거를 준다.
const BASE = 'https://apis.data.go.kr/1360000';
const SEOUL_GRID = 'nx=60&ny=127';
const SEOUL_STATION = 108;
const CONCURRENCY = 4;

async function request(path, query) {
  const url = `${BASE}/${path}?serviceKey=${process.env.SERVICE_KEY}&dataType=JSON&pageNo=1&${query}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const body = await res.json().catch(() => null);
  const code = body?.response?.header?.resultCode ?? body?.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode;
  if (code === '03') return []; // 데이터 없음
  if (code !== '00') throw Object.assign(new Error(`기상청 API 오류 ${code ?? res.status}`), { code });
  return body.response.body.items.item;
}

export const parseNcst = (items, date, hour) =>
  items.filter((i) => i.category === 'T1H').map((i) => ({ time: `${date}${hour}0000`, temp: Number(i.obsrValue) }));

export const parseAsos = (items) =>
  items.filter((i) => i.ta !== '' && i.ta != null)
    .map((i) => ({ time: `${i.tm.replace(/\D/g, '')}00`, temp: Number(i.ta) }));

/** 오늘 0시부터 지금까지의 시각별 기온. 받아 둔 시각은 다시 호출하지 않는다. */
export async function todayTemps(db, date, lastHour) {
  const have = new Set(db.byDate('temp', date).map((r) => r.time.slice(8, 10)));
  const todo = Array.from({ length: lastHour + 1 }, (_, h) => String(h).padStart(2, '0')).filter((h) => !have.has(h));
  const worker = async () => {
    for (let hour = todo.shift(); hour; hour = todo.shift()) {
      const items = await request(
        'VilageFcstInfoService_2.0/getUltraSrtNcst',
        `numOfRows=20&base_date=${date}&base_time=${hour}00&${SEOUL_GRID}`,
      );
      db.save('temp', parseNcst(items, date, hour));
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return db.byDate('temp', date);
}

export async function pastTemps(db, date) {
  const cached = db.byDate('temp', date);
  if (cached.length >= 24) return cached;
  const items = await request(
    'AsosHourlyInfoService/getWthrDataList',
    `numOfRows=24&dataCd=ASOS&dateCd=HR&startDt=${date}&startHh=00&endDt=${date}&endHh=23&stnIds=${SEOUL_STATION}`,
  );
  db.save('temp', parseAsos(items));
  return db.byDate('temp', date);
}
