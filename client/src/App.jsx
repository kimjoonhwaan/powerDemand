import { useCallback, useEffect, useRef, useState } from 'react';
import { FuelBars, GEN_FUELS, GenTrendChart, ReserveRateChart, SupplyChart } from './charts.jsx';
import Analysis from './Analysis.jsx';
import { Comparison, TodaySummary } from './Insights.jsx';
import { ageMinutes, alertLevel, gwh, mw, pct, stamp } from './format.js';

// 새로고침 버튼은 내 PC에서 열었을 때만 보여준다. 배포 화면은 열 때 한 번 조회한다.
const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const PATHS = { current: '/api/current', today: '/api/today', mix: '/api/mix', gen: '/api/mix/history' };
// 원본 API의 평소 지연을 감안한 '갱신 지연' 판정 기준(분)
const STALE_MINUTES = { current: 20, today: 20, mix: 20, gen: 60 };

async function request(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.json();
}

/** 화면을 열 때 한 번, 이후에는 reload를 부를 때만 조회한다. */
function useDashboard() {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const started = useRef(false);

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true }));
    let error = null;
    try {
      await request('/api/refresh', { method: 'POST' });
    } catch (err) {
      console.error(err);
      error = '새 데이터를 조회하지 못했습니다.';
    }
    // 조회에 실패해도 저장된 값은 보여준다.
    try {
      const entries = await Promise.all(
        Object.entries(PATHS).map(async ([key, path]) => [key, await request(path)]),
      );
      setState({ data: Object.fromEntries(entries), error, loading: false });
    } catch (err) {
      console.error(err);
      setState((prev) => ({ ...prev, error: '서버에서 데이터를 가져오지 못했습니다.', loading: false }));
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    reload();
  }, [reload]);

  return { ...state, reload };
}

function Stat({ label, value, unit, sub }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{value}<small>{unit}</small></div>
      {sub && <div className="label">{sub}</div>}
    </div>
  );
}

function Panel({ title, note, source, stale, empty, wide, children }) {
  return (
    <section className={`card${wide ? ' wide' : ''}`}>
      <h2>
        {title}
        {(stale || source?.error) && <span className="badge warning">⚠ 갱신 지연</span>}
      </h2>
      {note && <p className="label">{note}</p>}
      {empty ? <p className="label">{source?.error ? '데이터를 수집하지 못했습니다.' : '데이터를 수집하는 중입니다.'}</p> : children}
    </section>
  );
}

export default function App() {
  const { data, error, loading, reload } = useDashboard();
  const [tab, setTab] = useState('live');
  const tabs = (
    <nav className="tabs">
      {[['live', '실시간'], ['analysis', '발전량 분석']].map(([key, label]) => (
        <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
      ))}
    </nav>
  );
  if (tab === 'analysis') {
    return (
      <main>
        <header>
          <h1>전력수급 대시보드</h1>
          {tabs}
        </header>
        <Analysis />
      </main>
    );
  }
  const button = IS_LOCAL && (
    <button type="button" className="refresh" onClick={reload} disabled={loading}>
      {loading ? '조회 중…' : '↻ 새로고침'}
    </button>
  );
  if (!data) {
    return (
      <main>
        {tabs}
        <p>{loading ? '불러오는 중…' : error}</p>
        {!loading && button}
      </main>
    );
  }

  const { current, today, mix, gen } = data;
  const s = current.data;
  const m = mix.data;
  const isStale = (key, time) => Boolean(time) && ageMinutes(time) > STALE_MINUTES[key];
  const level = s && alertLevel(s.operReservePwr);
  // 5분 간격 MW 값을 더해 에너지(MWh)로 바꾼다.
  const energy = (key) => gen.items.reduce((sum, row) => sum + row[key], 0) / 12;
  const rows24 = GEN_FUELS.map((f) => ({ ...f, value: energy(f.key) }));
  const total24 = energy('total');
  const pumped24 = energy('pumped');
  const green24 = energy('renewable') + energy('solar') + energy('hydro');
  const period = gen.items.length ? `${stamp(gen.items[0].time)} ~ ${stamp(gen.items.at(-1).time)}` : '';
  const shortfall = gen.items.length < 288 ? ` · 288개 중 ${gen.items.length}개 구간` : '';

  return (
    <main>
      <header>
        <h1>전력수급 대시보드</h1>
        {tabs}
        {level && <span className={`badge ${level.tone}`}>{level.icon} 수급 {level.label}</span>}
        <span className="label">기준 {stamp(s?.time)} (KST)</span>
        {(isStale('current', s?.time) || current.status.error) && <span className="badge warning">⚠ 갱신 지연</span>}
        {button}
      </header>
      {error && <p className="badge critical">⛔ {error}</p>}

      {s ? (
        <div className="stats">
          <Stat label="현재수요" value={mw(s.currPwrTot)} unit="MW" />
          <Stat label="공급능력" value={mw(s.suppAbility)} unit="MW" />
          <Stat label="공급예비력" value={mw(s.suppReservePwr)} unit="MW" sub={`예비율 ${pct(s.suppReserveRate)}`} />
          <Stat label="운영예비력" value={mw(s.operReservePwr)} unit="MW" sub={`예비율 ${pct(s.operReserveRate)}`} />
          <Stat label="최대예측수요" value={mw(s.forecastLoad)} unit="MW" />
        </div>
      ) : (
        <p className="card label">{current.status.error ? '현재 수급현황을 수집하지 못했습니다.' : '데이터를 수집하는 중입니다.'}</p>
      )}

      <TodaySummary items={today.items} />
      <Comparison version={data} />

      <div className="grid">
        <Panel title="수급 추이 (MW)" note={stamp(today.items.at(-1)?.time).slice(0, 10)} source={today.status}
          stale={isStale('today', today.items.at(-1)?.time)} empty={!today.items.length}>
          <SupplyChart items={today.items} />
        </Panel>
        <Panel title="예비율 추이 (%)" source={today.status} empty={!today.items.length}>
          <ReserveRateChart items={today.items} />
        </Panel>
        <Panel title="최근 24시간 발전량 (GWh)" note={`${period}${shortfall}`} source={gen.status}
          stale={isStale('gen', gen.items.at(-1)?.time)} empty={!gen.items.length}>
          <div className="stats compact">
            <Stat label="총 발전량" value={gwh(total24)} unit="GWh" />
            <Stat label="신재생 비중" value={pct((green24 / total24) * 100)} sub="태양광·수력 포함" />
            <Stat label="양수 (순)" value={gwh(pumped24)} unit="GWh" sub={pumped24 < 0 ? '펌핑이 더 많음' : '발전이 더 많음'} />
          </div>
          <FuelBars rows={rows24} format={gwh} unit="GWh" />
        </Panel>
        <Panel title="현재 수요 구성" note={m && stamp(m.time)} source={mix.status} stale={isStale('mix', m?.time)} empty={!m}>
          {m && (
            <div className="stats compact">
              <Stat label="시장수요" value={mw(m.total)} unit="MW" />
              <Stat label="PPA 추정" value={mw(m.ppa)} unit="MW" />
              <Stat label="BTM 추정" value={mw(m.btm)} unit="MW" />
              <Stat label="추계 총수요" value={mw(m.total + m.ppa + m.btm)} unit="MW" sub="시장수요 + PPA + BTM" />
            </div>
          )}
        </Panel>
        <Panel wide title="최근 24시간 원별 발전량 추이 (MW)" note="점선 왼쪽은 오늘, 흐린 오른쪽은 어제 값. 양수는 누적에서 제외(표에서 확인)" source={gen.status}
          empty={!gen.items.length}>
          <GenTrendChart items={gen.items} />
        </Panel>
      </div>
      <footer className="label">자료: 한국전력거래소, 기상청, 공공데이터포털. {IS_LOCAL ? '화면을 열 때와 새로고침을 누를 때 조회.' : '화면을 열 때 조회.'}</footer>
    </main>
  );
}
