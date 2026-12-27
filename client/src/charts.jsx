import { useSyncExternalStore } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart,
  ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { FUELS, clock, hhmm, minuteOfDay, mw, pct } from './format.js';

export const tick = { fill: 'var(--ink-2)', fontSize: 12 };
export const tooltipStyle = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 },
  labelStyle: { color: 'var(--ink)' },
  itemStyle: { color: 'var(--ink)' },
};
const legend = <Legend formatter={(v) => <span style={{ color: 'var(--ink-2)' }}>{v}</span>} />;
export const grid = <CartesianGrid stroke="var(--grid)" vertical={false} />;

// style.css의 모바일 기준과 같은 폭
const narrowQuery = window.matchMedia('(max-width: 600px)');
const subscribeNarrow = (onChange) => {
  narrowQuery.addEventListener('change', onChange);
  return () => narrowQuery.removeEventListener('change', onChange);
};
export const useNarrow = () => useSyncExternalStore(subscribeNarrow, () => narrowQuery.matches);
export const yWidth = (narrow) => (narrow ? 48 : 64);

// 00:00~24:00 눈금. 좁은 화면은 6시간, 넓은 화면은 3시간 간격
const hourTicks = (step) => Array.from({ length: 24 / step + 1 }, (_, i) => i * step * 60);
export const timeAxis = (narrow) => (
  <XAxis dataKey="minute" type="number" domain={[0, 1440]} ticks={hourTicks(narrow ? 6 : 3)} interval={0}
    tickFormatter={clock} tick={tick} stroke="var(--axis)" />
);
const withMinute = (items) => items.map((row) => ({ ...row, minute: minuteOfDay(row.time) }));
const mwAxis = (domain, narrow) => <YAxis tick={tick} stroke="var(--axis)" tickFormatter={mw} width={yWidth(narrow)} domain={domain} />;

/** 차트의 값을 표로도 읽을 수 있게 한다. */
export function DataTable({ rows, columns }) {
  return (
    <details>
      <summary>표로 보기</summary>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.time ?? row.label}>
                {columns.map((c) => <td key={c.key}>{(c.format ?? mw)(row[c.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export const LegendList = ({ fuels }) => (
  <ul className="legend">
    {fuels.map((f) => (
      <li key={f.key}><i style={{ background: f.color }} />{f.label}</li>
    ))}
  </ul>
);

const timeColumn = { key: 'time', label: '시각', format: hhmm };

export function SupplyChart({ items }) {
  const narrow = useNarrow();
  const series = [
    { key: 'suppAbility', label: '공급능력', color: 'var(--s2)' },
    { key: 'currPwrTot', label: '현재수요', color: 'var(--s1)' },
  ];
  return (
    <>
      <ResponsiveContainer width="100%" height={narrow ? 240 : 280}>
        <LineChart data={withMinute(items)} margin={{ right: 20 }}>
          {grid}{timeAxis(narrow)}{mwAxis([(min) => Math.floor(min / 10000) * 10000, 'auto'], narrow)}
          <Tooltip {...tooltipStyle} labelFormatter={clock} formatter={(v) => `${mw(v)} MW`} />
          {legend}
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <DataTable rows={items} columns={[timeColumn, ...series]} />
    </>
  );
}

export function ReserveRateChart({ items }) {
  const narrow = useNarrow();
  const series = [
    { key: 'suppReserveRate', label: '공급예비율', color: 'var(--s1)' },
    { key: 'operReserveRate', label: '운영예비율', color: 'var(--s2)' },
  ];
  return (
    <>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={withMinute(items)} margin={{ right: 20 }}>
          {grid}{timeAxis(narrow)}
          <YAxis tick={tick} stroke="var(--axis)" unit="%" width={yWidth(narrow)} />
          <Tooltip {...tooltipStyle} labelFormatter={clock} formatter={(v) => pct(v)} />
          {legend}
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <DataTable rows={items} columns={[timeColumn, ...series.map((s) => ({ ...s, format: pct }))]} />
    </>
  );
}

// 원별 추이 API는 풍력을 신재생에 합쳐서 준다.
export const GEN_FUELS = FUELS.filter((f) => f.key !== 'wind').map((f) =>
  f.key === 'renewable' ? { ...f, label: '신재생(풍력 포함)' } : f,
);

/** 발전원별 값 가로 막대. rows: { key, label, color, value } */
export function FuelBars({ rows, format, unit }) {
  const narrow = useNarrow();
  return (
    <>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={rows} layout="vertical" margin={{ right: narrow ? 52 : 72 }}>
          <XAxis type="number" hide domain={[0, 'auto']} />
          <YAxis type="category" dataKey="label" tick={tick} stroke="var(--axis)" width={narrow ? 92 : 110} />
          <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--grid)' }} formatter={(v) => [`${format(v)} ${unit}`, '발전량']} />
          <Bar dataKey="value" barSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.key} fill={r.color} />)}
            <LabelList dataKey="value" position="right" formatter={format} fill="var(--ink)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <DataTable rows={rows} columns={[{ key: 'label', label: '발전원', format: (v) => v }, { key: 'value', label: unit, format }]} />
    </>
  );
}

const dayTime = (t) => (t ? `${t.slice(4, 6)}/${t.slice(6, 8)} ${hhmm(t)}` : '');

export function GenTrendChart({ items }) {
  const narrow = useNarrow();
  // 최근 24시간을 시각순(00:00~24:00)으로 다시 놓는다. 마지막 시각 이후는 어제 값이다.
  const last = items.at(-1).time;
  const data = withMinute(items).sort((a, b) => a.minute - b.minute);
  const now = minuteOfDay(last);
  const hasYesterday = items.some((row) => row.time.slice(0, 8) !== last.slice(0, 8));
  return (
    <>
      <ResponsiveContainer width="100%" height={narrow ? 260 : 340}>
        <AreaChart data={data} margin={{ top: 18, right: 20 }}>
          {grid}{timeAxis(narrow)}{mwAxis([0, 'auto'], narrow)}
          <Tooltip {...tooltipStyle} labelFormatter={(m, payload) => dayTime(payload?.[0]?.payload.time)} formatter={(v) => `${mw(v)} MW`}
            itemSorter={(item) => GEN_FUELS.findIndex((f) => f.key === item.dataKey)} />
          {GEN_FUELS.map((f) => (
            <Area key={f.key} dataKey={f.key} name={f.label} stackId="gen" fill={f.color} fillOpacity={1}
              stroke="var(--surface)" strokeWidth={1} isAnimationActive={false} />
          ))}
          {hasYesterday && <ReferenceArea x1={now} x2={1440} fill="var(--surface)" fillOpacity={0.55} zIndex={150} />}
          {hasYesterday && (
            <ReferenceLine x={now} stroke="var(--ink-2)" strokeDasharray="4 3" zIndex={160}
              label={{ value: narrow ? '◀ 오늘 | 어제 ▶' : `◀ 오늘 | 어제 ▶ (${hhmm(last)})`, position: 'top', fill: 'var(--ink-2)', fontSize: 12 }} />
          )}
        </AreaChart>
      </ResponsiveContainer>
      <LegendList fuels={GEN_FUELS} />
      <DataTable rows={items} columns={[{ key: 'time', label: '시각', format: dayTime }, ...GEN_FUELS, { key: 'pumped', label: '양수' }, { key: 'total', label: '합계' }]} />
    </>
  );
}
