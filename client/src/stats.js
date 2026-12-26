import { minuteOfDay } from './format.js';

const withMinute = (rows) => rows.map((r) => ({ ...r, minute: minuteOfDay(r.time) }));
export const maxBy = (rows, key) => rows.reduce((a, b) => (a == null || b[key] > a[key] ? b : a), null);
export const minBy = (rows, key) => rows.reduce((a, b) => (a == null || b[key] < a[key] ? b : a), null);

/** 각 시점의 수요에서 정확히 1시간 전 수요를 뺀 값 */
export function hourChanges(rows, key) {
  const list = withMinute(rows);
  const at = new Map(list.map((r) => [r.minute, r[key]]));
  return list.filter((r) => at.has(r.minute - 60))
    .map((r) => ({ time: r.time, minute: r.minute, change: r[key] - at.get(r.minute - 60) }));
}

/** 오늘 마지막 시각까지의 같은 구간끼리 비교한다. */
export function sameWindow(today, base) {
  const last = today.at(-1);
  if (!last) return null;
  const until = minuteOfDay(last.time);
  const window = withMinute(base).filter((r) => r.minute <= until);
  const same = window.find((r) => r.minute === until) ?? null;
  return {
    now: last,
    same,
    peak: maxBy(today, 'demand'),
    basePeak: maxBy(window, 'demand'),
  };
}
