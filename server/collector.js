import { fetchItems, todayKst, toSupply, toMix, toGen } from './kpx.js';

// 연속 클릭이나 여러 접속자가 일일 호출 한도를 쓰지 않도록 두는 최소 간격
const COOLDOWN_MS = 10 * 1000;

const JOBS = [
  { name: 'current', kind: 'supply', rows: 10, map: toSupply },
  { name: 'today', kind: 'supply', rows: 1000, map: toSupply },
  { name: 'mix', kind: 'mix', rows: 10, map: toMix },
  { name: 'gen', kind: 'gen', rows: 1000, map: toGen },
];

/** API별 마지막 수집 결과 */
export const status = Object.fromEntries(JOBS.map((j) => [j.name, { okAt: null, error: null }]));

export async function collectOnce(db) {
  await Promise.all(
    JOBS.map(async ({ name, kind, rows, map }) => {
      try {
        const items = await fetchItems(name, rows);
        // 최근 24시간 합계에는 어제 데이터도 필요하다. 하루치(288건)가 다 있으면 다시 받지 않는다.
        if (name === 'gen') {
          const yesterday = todayKst(Date.now() - 86400000);
          if (db.countDay(kind, yesterday) < 288) items.push(...(await fetchItems(name, rows, yesterday)));
        }
        db.save(kind, items.map(map));
        status[name] = { okAt: new Date().toISOString(), error: null };
        console.log(`[collect] ${name}: ${items.length}건`);
      } catch (err) {
        const cause = err.cause?.code ? ` (${err.cause.code})` : '';
        status[name] = { ...status[name], error: `${err.message}${cause}` };
        console.error(`[collect] ${name} 실패: ${err.message}${cause}`);
      }
    }),
  );
}

let running = null;
let lastOkAt = 0;

/** 화면 요청으로 수집한다. 진행 중이면 그 결과를 함께 기다린다. */
export function refresh(db) {
  if (running) return running;
  if (Date.now() - lastOkAt < COOLDOWN_MS) return Promise.resolve();
  running = collectOnce(db)
    .then(() => {
      if (Object.values(status).every((s) => !s.error)) lastOkAt = Date.now();
    })
    .finally(() => {
      running = null;
    });
  return running;
}
