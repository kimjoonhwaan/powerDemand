import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DataTable, LegendList, grid, tick, timeAxis, tooltipStyle, useNarrow, yWidth } from './charts.jsx';
import { clock, hhmm, minuteOfDay, mw, stamp } from './format.js';
import { hourChanges, maxBy, minBy, sameWindow } from './stats.js';

const OPTIONS = [[1, '어제'], [7, '전주 같은 요일'], [364, '전년 같은 요일']];
const signed = (v, format = mw) => `${v > 0 ? '+' : ''}${format(v)}`;
const degree = (v) => (v == null ? '-' : `${v.toFixed(1)}℃`);
const weekday = (d) => '일월화수목금토'[new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8))).getUTCDay()];
const dateText = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} (${weekday(d)})`;

function Card({ label, value, unit, sub }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{value}{unit && <small>{unit}</small>}</div>
      {sub && <div className="label">{sub}</div>}
    </div>
  );
}

/** 오늘의 수급 기록. 이미 받은 데이터로만 계산한다. */
export function TodaySummary({ items }) {
  const narrow = useNarrow();
  if (!items.length) return null;
  const peak = maxBy(items, 'currPwrTot');
  const low = minBy(items, 'currPwrTot');
  const tight = minBy(items, 'operReservePwr');
  const changes = hourChanges(items, 'currPwrTot');
  const latest = changes.at(-1);
  const up = maxBy(changes, 'change');
  const down = minBy(changes, 'change');
  const bars = changes.filter((c) => c.minute % 60 === 0);
  return (
    <>
      <div className="stats">
        <Card label="오늘 최대수요" value={mw(peak.currPwrTot)} unit="MW" sub={hhmm(peak.time)} />
        <Card label="오늘 최소수요" value={mw(low.currPwrTot)} unit="MW" sub={hhmm(low.time)} />
        <Card label="최근 1시간 수요 변화" value={latest ? signed(latest.change) : '-'} unit={latest && 'MW'} sub={latest && `${hhmm(latest.time)} 기준`} />
        <Card label="1시간 최대 증가 / 감소" value={up ? <><span>▲{mw(up.change)}</span> <span>▼{mw(Math.abs(down.change))}</span></> : '-'}
          sub={up && `MW · ${hhmm(up.time)} / ${hhmm(down.time)}까지`} />
        <Card label="가장 빠듯했던 시각" value={hhmm(tight.time)} sub={`운영예비력 ${mw(tight.operReservePwr)} MW`} />
      </div>
      {bars.length > 0 && (
        <section className="card">
          <h2>시간대별 수요 증감 (MW)</h2>
          <p className="label">각 정시 수요에서 1시간 전 수요를 뺀 값</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={bars} margin={{ right: 20 }}>
              {grid}
              <XAxis dataKey="minute" tickFormatter={clock} tick={tick} stroke="var(--axis)" minTickGap={16} />
              <YAxis tick={tick} stroke="var(--axis)" tickFormatter={mw} width={yWidth(narrow)} />
              <ReferenceLine y={0} stroke="var(--axis)" />
              <Tooltip {...tooltipStyle} cursor={{ fill: 'var(--grid)' }} labelFormatter={clock} formatter={(v) => [`${signed(v)} MW`, '증감']} />
              <Bar dataKey="change" isAnimationActive={false}>
                {bars.map((b) => <Cell key={b.time} fill={b.change >= 0 ? 'var(--s8)' : 'var(--s1)'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <LegendList fuels={[{ key: 'up', label: '증가', color: 'var(--s8)' }, { key: 'down', label: '감소', color: 'var(--s1)' }]} />
          <DataTable rows={bars} columns={[{ key: 'time', label: '시각', format: hhmm }, { key: 'change', label: '증감(MW)', format: signed }]} />
        </section>
      )}
    </>
  );
}

/** 두 날짜의 값을 시각(분)으로 맞춘다. */
function merge(today, base, key) {
  const rows = new Map();
  for (const [name, list] of [['today', today], ['base', base]]) {
    for (const r of list) {
      const minute = minuteOfDay(r.time);
      rows.set(minute, { ...rows.get(minute), minute, time: r.time, [name]: r[key] });
    }
  }
  return [...rows.values()].sort((a, b) => a.minute - b.minute);
}

function TwoDayChart({ rows, labels, format, unit, domain }) {
  const narrow = useNarrow();
  const series = [
    { key: 'base', label: labels[1], color: 'var(--ink-2)', dash: '5 4' },
    { key: 'today', label: labels[0], color: 'var(--s1)' },
  ];
  return (
    <>
      <ResponsiveContainer width="100%" height={narrow ? 220 : 260}>
        <LineChart data={rows} margin={{ right: 20 }}>
          {grid}
          {timeAxis(narrow)}
          <YAxis tick={tick} stroke="var(--axis)" tickFormatter={format} width={yWidth(narrow)} domain={domain} />
          <Tooltip {...tooltipStyle} labelFormatter={clock} formatter={(v) => `${format(v)}${unit}`} />
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash}
              dot={false} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <LegendList fuels={[...series].reverse()} />
      <DataTable rows={rows.map((r) => ({ ...r, label: clock(r.minute), time: r.minute }))}
        columns={[{ key: 'label', label: '시각', format: (v) => v }, ...[...series].reverse().map((s) => ({ ...s, format: (v) => (v == null ? '-' : format(v)) }))]} />
    </>
  );
}

/** version이 바뀌면(새로고침) 다시 불러온다. */
export function Comparison({ version }) {
  const [offset, setOffset] = useState(7);
  const [state, setState] = useState({ result: null, error: null, loading: true });

  useEffect(() => {
    let alive = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    fetch(`/api/compare?offset=${offset}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        if (alive) setState({ result: { ...body, offset }, error: null, loading: false });
      })
      .catch((err) => {
        console.error(err);
        if (alive) setState({ result: null, error: err.message, loading: false });
      });
    return () => {
      alive = false;
    };
  }, [offset, version]);

  const { result, error, loading } = state;
  const name = OPTIONS.find(([n]) => n === (result?.offset ?? offset))[1];
  const summary = result && sameWindow(result.today.demand, result.base.demand);
  const temps = result && merge(result.today.temps.items, result.base.temps.items, 'temp');
  const tempNow = result?.today.temps.items.at(-1);
  const tempSame = tempNow && result.base.temps.items.find((r) => r.time.slice(8) === tempNow.time.slice(8));
  const diff = (a, b) => (a && b
    ? <><span>{signed(a.demand - b.demand)} MW</span> <span>({signed(((a.demand - b.demand) / b.demand) * 100, (v) => v.toFixed(1))}%)</span></>
    : '-');

  return (
    <>
      <div className="controls compare">
        <strong className="controls-title">비교 대상</strong>
        {OPTIONS.map(([n, label]) => (
          <button key={n} type="button" aria-pressed={offset === n} onClick={() => setOffset(n)}>{label}</button>
        ))}
        {result && <span className="label">{dateText(result.today.date)} vs {dateText(result.base.date)}</span>}
        {loading && <span className="label">조회 중…</span>}
      </div>
      {error && <p className="badge critical">⛔ {error}</p>}
      {result && (
        <>
          <div className="stats">
            <Card label={`같은 시각 수요 (${hhmm(summary?.now.time)})`} value={diff(summary?.now, summary?.same)} sub={`${name} 대비`} />
            <Card label="같은 시간대까지 최대수요" value={diff(summary?.peak, summary?.basePeak)} sub={`${name} 대비`} />
            <Card label="서울 기온" value={degree(tempNow?.temp)}
              sub={tempSame ? `${name} ${degree(tempSame.temp)} (${signed(tempNow.temp - tempSame.temp, (v) => v.toFixed(1))}℃)` : tempNow && stamp(tempNow.time).slice(11)} />
          </div>
          <div className="grid">
            <section className="card">
              <h2>수요 비교 (MW)</h2>
              {result.base.demand.length === 0 && <p className="label">비교 날짜의 데이터가 없습니다.</p>}
              <TwoDayChart rows={merge(result.today.demand, result.base.demand, 'demand')} labels={['오늘', name]}
                format={mw} unit=" MW" domain={[(min) => Math.floor(min / 10000) * 10000, 'auto']} />
            </section>
            <section className="card">
              <h2>기온 비교 (서울, ℃)</h2>
              {[result.today.temps.error && `오늘: ${result.today.temps.error}`, result.base.temps.error && `${name}: ${result.base.temps.error}`]
                .filter(Boolean).map((text) => <p key={text} className="label">⚠ {text}</p>)}
              {temps.length > 0
                ? <TwoDayChart rows={temps} labels={['오늘', name]} format={(v) => v.toFixed(1)} unit="℃" domain={['auto', 'auto']} />
                : <p className="label">표시할 기온이 없습니다.</p>}
            </section>
          </div>
        </>
      )}
    </>
  );
}
