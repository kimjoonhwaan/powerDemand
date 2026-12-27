import { useCallback, useEffect, useRef, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DataTable, FuelBars, LegendList, grid, tick, tooltipStyle, useNarrow, yWidth } from './charts.jsx';
import { dayLabel, gwh, mw, pct } from './format.js';

// 색은 실시간 화면과 같은 발전원을 따라간다.
const FUELS = [
  { key: 'nuclear', label: '원자력', color: 'var(--s1)' },
  { key: 'coal', label: '석탄', color: 'var(--s2)' },
  { key: 'gas', label: 'LNG', color: 'var(--s3)' },
  { key: 'renewable', label: '신재생·기타', color: 'var(--s4)' },
  { key: 'pumped', label: '양수', color: 'var(--ink-2)' },
  { key: 'hydro', label: '수력', color: 'var(--s7)' },
  { key: 'oil', label: '유류', color: 'var(--s8)' },
];
const PRESETS = [7, 30, 90];

const toInput = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
const fromInput = (v) => v.replaceAll('-', '');
const shift = (input, days) => new Date(Date.parse(input) + days * 86400000).toISOString().slice(0, 10);
const sum = (values) => values.reduce((a, b) => a + b, 0);

async function getJson(url) {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

function Stack({ data, xKey, xFormat, format, unit, fuels, type, ticks }) {
  const Chart = type === 'bar' ? BarChart : AreaChart;
  const narrow = useNarrow();
  return (
    <>
      <ResponsiveContainer width="100%" height={narrow ? 250 : 320}>
        <Chart data={data}>
          {grid}
          <XAxis dataKey={xKey} tickFormatter={xFormat} tick={tick} stroke="var(--axis)" minTickGap={24}
            {...(ticks && { ticks, interval: 0 })} />
          <YAxis tick={tick} stroke="var(--axis)" tickFormatter={format} width={yWidth(narrow)} />
          <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--grid)' }} labelFormatter={xFormat}
            formatter={(v) => `${format(v)} ${unit}`}
            itemSorter={(item) => fuels.findIndex((f) => f.key === item.dataKey)} />
          {fuels.map((f) => {
            const common = { dataKey: f.key, name: f.label, stackId: 'a', fill: f.color, stroke: 'var(--surface)', isAnimationActive: false };
            return type === 'bar' ? <Bar key={f.key} {...common} strokeWidth={1} /> : <Area key={f.key} {...common} fillOpacity={1} strokeWidth={1} />;
          })}
        </Chart>
      </ResponsiveContainer>
      <LegendList fuels={fuels} />
      <DataTable rows={data.map((r) => ({ ...r, label: r[xKey] }))}
        columns={[{ key: 'label', label: '구분', format: xFormat }, ...fuels.map((f) => ({ ...f, format }))]} />
    </>
  );
}

export default function Analysis() {
  const [latest, setLatest] = useState(null);
  const [range, setRange] = useState({ from: '', to: '' });
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(() => FUELS.map((f) => f.key));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const started = useRef(false);

  const load = useCallback(async ({ from, to }) => {
    setLoading(true);
    setError(null);
    try {
      setResult(await getJson(`/api/analysis?from=${fromInput(from)}&to=${fromInput(to)}`));
    } catch (err) {
      console.error(err);
      setResult(null);
      setError(err.message);
    }
    setLoading(false);
  }, []);

  const preset = (end, days) => {
    const next = { from: shift(end, 1 - days), to: end };
    setRange(next);
    load(next);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    getJson('/api/analysis/latest')
      .then(({ date }) => {
        setLatest(toInput(date));
        preset(toInput(date), 30);
      })
      .catch((err) => {
        console.error(err);
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const fuels = FUELS.filter((f) => selected.includes(f.key));
  const days = result?.days ?? [];
  const daily = days.map((d) => ({
    date: d.date,
    ...Object.fromEntries(fuels.map((f) => [f.key, sum(d.fuels[f.key] ?? [])])),
  }));
  const hourly = Array.from({ length: 24 }, (_, h) => ({
    hour: h + 1,
    ...Object.fromEntries(fuels.map((f) => [f.key, sum(days.map((d) => d.fuels[f.key]?.[h] ?? 0)) / (days.length || 1)])),
  }));
  const byFuel = fuels.map((f) => ({ ...f, value: sum(daily.map((d) => d[f.key])) }));
  const total = sum(byFuel.map((f) => f.value));
  const dayTotals = daily.map((d) => ({ date: d.date, value: sum(fuels.map((f) => d[f.key])) }));
  const peak = dayTotals.reduce((a, b) => (b.value > a.value ? b : a), { date: '', value: 0 });
  const green = sum(byFuel.filter((f) => f.key === 'renewable' || f.key === 'hydro').map((f) => f.value));

  const toggle = (key) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  return (
    <>
      <p className="label">정산 발전량 기준 (전력시장 발전기). {latest && `최신 데이터: ${latest}`}</p>
      <form className="controls range" onSubmit={(e) => { e.preventDefault(); load(range); }}>
        <input type="date" aria-label="시작일" required value={range.from} max={latest ?? undefined}
          onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <span>~</span>
        <input type="date" aria-label="종료일" required value={range.to} max={latest ?? undefined}
          onChange={(e) => setRange({ ...range, to: e.target.value })} />
        <button type="submit" disabled={loading || !latest}>{loading ? '조회 중…' : '조회'}</button>
        {PRESETS.map((n) => (
          <button key={n} type="button" disabled={loading || !latest} onClick={() => preset(range.to || latest, n)}>{n}일</button>
        ))}
      </form>
      <div className="controls fuels">
        {FUELS.map((f) => (
          <label key={f.key}>
            <input type="checkbox" checked={selected.includes(f.key)} onChange={() => toggle(f.key)} />
            <i style={{ background: f.color }} />{f.label}
          </label>
        ))}
      </div>

      {error && <p className="badge critical">⛔ {error}</p>}
      {loading && <p className="label">처음 조회하는 기간은 날짜별로 받아오므로 1분 정도 걸릴 수 있습니다.</p>}
      {!loading && result?.missing.length > 0 && (
        <p className="badge warning">⚠ {result.missing.length}일은 데이터가 없어 제외했습니다</p>
      )}
      {!loading && days.length > 0 && fuels.length > 0 && (
        <>
          <div className="stats">
            {[
              ['총 발전량', `${gwh(total)} GWh`, `${days.length}일`],
              ['일평균', `${gwh(total / days.length)} GWh`],
              ['최대 발전일', `${gwh(peak.value)} GWh`, peak.date && toInput(peak.date)],
              ['신재생·수력 비중', pct(total ? (green / total) * 100 : 0), '선택한 연료 대비'],
            ].map(([label, value, sub]) => (
              <div className="card stat" key={label}>
                <div className="label">{label}</div>
                <div className="value">{value}</div>
                {sub && <div className="label">{sub}</div>}
              </div>
            ))}
          </div>
          <div className="grid">
            <section className="card wide">
              <h2>일별 발전량 (GWh)</h2>
              <Stack type="bar" data={daily} xKey="date" xFormat={(d) => (d ? dayLabel(String(d)) : '')} format={gwh} unit="GWh" fuels={fuels} />
            </section>
            <section className="card">
              <h2>연료별 합계 (GWh)</h2>
              <FuelBars rows={byFuel} format={gwh} unit="GWh" />
              <DataTable rows={byFuel.map((f) => ({ label: f.label, share: total ? (f.value / total) * 100 : 0 }))}
                columns={[{ key: 'label', label: '발전원', format: (v) => v }, { key: 'share', label: '비중', format: pct }]} />
            </section>
            <section className="card">
              <h2>시간대별 평균 (MWh)</h2>
              <Stack type="area" data={hourly} xKey="hour" ticks={[1, 3, 6, 9, 12, 15, 18, 21, 24]} xFormat={(h) => `${h}시`} format={mw} unit="MWh" fuels={fuels} />
            </section>
          </div>
        </>
      )}
    </>
  );
}
