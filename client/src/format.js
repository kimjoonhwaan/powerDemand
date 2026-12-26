export const mw = (v) => (v == null ? '-' : Math.round(v).toLocaleString('ko-KR'));
export const pct = (v) => (v == null ? '-' : `${v.toFixed(1)}%`);
export const hhmm = (t) => (t ? `${t.slice(8, 10)}:${t.slice(10, 12)}` : '-');
/** 0시부터 지난 분. 24시간 시간축의 좌표로 쓴다. */
export const minuteOfDay = (t) => Number(t.slice(8, 10)) * 60 + Number(t.slice(10, 12));
export const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const gwh = (mwh) => (mwh / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
export const dayLabel = (d) => `${d.slice(4, 6)}/${d.slice(6, 8)}`;
export const stamp = (t) => (t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} ${hhmm(t)}` : '-');

/** KST 'YYYYMMDDHHmmss'가 지금보다 몇 분 전인지 */
export function ageMinutes(t, now = Date.now()) {
  const iso = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:00+09:00`;
  return (now - Date.parse(iso)) / 60000;
}

// 운영예비력(MW) 기준 수급 비상단계. 낮은 단계부터 검사한다.
const LEVELS = [
  { below: 1500, label: '심각', tone: 'critical', icon: '⛔' },
  { below: 2500, label: '경계', tone: 'critical', icon: '⚠' },
  { below: 3500, label: '주의', tone: 'serious', icon: '⚠' },
  { below: 4500, label: '관심', tone: 'warning', icon: '⚠' },
  { below: 5500, label: '준비', tone: 'warning', icon: '●' },
];

export const alertLevel = (reserve) =>
  LEVELS.find((l) => reserve < l.below) ?? { label: '정상', tone: 'good', icon: '✓' };

// 색은 발전원을 따라간다(순서 고정).
export const FUELS = [
  { key: 'nuclear', label: '원자력', color: 'var(--s1)' },
  { key: 'coal', label: '석탄', color: 'var(--s2)' },
  { key: 'gas', label: '가스', color: 'var(--s3)' },
  { key: 'renewable', label: '신재생', color: 'var(--s4)' },
  { key: 'solar', label: '태양광', color: 'var(--s5)' },
  { key: 'wind', label: '풍력', color: 'var(--s6)' },
  { key: 'hydro', label: '수력', color: 'var(--s7)' },
  { key: 'oil', label: '유류', color: 'var(--s8)' },
];
