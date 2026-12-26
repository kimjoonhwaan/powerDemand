import { XMLParser } from 'fast-xml-parser';

const BASE = 'https://apis.data.go.kr/B552115';
const parser = new XMLParser({ parseTagValue: false, isArray: (name) => name === 'item' });

export const ENDPOINTS = {
  current: 'sukub5mMaxDatetime2/getSukub5mMaxDatetime2',
  today: 'Sukub5mToday/getSukub5mToday',
  mix: 'sumperfuel5m/getSumperfuel5m',
  gen: 'PwrAmountByGen/getPwrAmountByGen',
};

/** 응답 XML에서 item 배열을 꺼낸다. 정상 코드가 아니면 오류를 던진다. */
export function parseResponse(xml) {
  const doc = parser.parse(xml);
  const gatewayError = doc.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gatewayError) {
    throw new Error(`API 오류 ${gatewayError.returnReasonCode}: ${gatewayError.errMsg}`);
  }
  const code = doc.response?.header?.resultCode;
  if (code !== '00') {
    throw new Error(`API 오류 ${code ?? '(형식 불명)'}: ${doc.response?.header?.resultMsg ?? xml.slice(0, 120)}`);
  }
  return doc.response.body?.items?.item ?? [];
}

/** 서버 시간대와 무관한 KST 오늘 날짜(YYYYMMDD) */
export const todayKst = (now = Date.now()) =>
  new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replaceAll('-', '');

/** 게이트웨이가 간헐적으로 01(APPLICATION_ERROR)을 내므로 다시 시도한다. */
async function request(label, path, query) {
  const key = process.env.SERVICE_KEY;
  if (!key) throw new Error('SERVICE_KEY 환경변수가 없습니다');
  // 키는 이미 URL 인코딩된 값이므로 그대로 붙인다.
  const url = `${BASE}/${path}?serviceKey=${key}&dataType=xml&${query}`;
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    try {
      return parseResponse(text);
    } catch (err) {
      if (attempt >= 3) throw new Error(`[${label}] HTTP ${res.status} ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
}

export function fetchItems(name, numOfRows = 1000, date = todayKst()) {
  // PwrAmountByGen은 날짜가 없으면 전체 이력을 돌려주므로 날짜로 한정한다.
  // 나머지 API는 원래 최신/오늘 데이터만 주며, Sukub5mToday는 baseDate를 붙이면 오류가 난다.
  const suffix = name === 'gen' ? `&baseDate=${date}` : '';
  return request(name, ENDPOINTS[name], `numOfRows=${numOfRows}&pageNo=1${suffix}`);
}

/** 정산 발전량. tradeYmd를 빼면 최신 날짜부터 나온다. */
export function fetchSettlement({ numOfRows, tradeYmd }) {
  const suffix = tradeYmd ? `&tradeYmd=${tradeYmd}` : '';
  return request('settlement', 'PvAmountByPwrGen/getPvAmountByPwrGen', `numOfRows=${numOfRows}&pageNo=1${suffix}`);
}

const num = (v) => (v === undefined || v === '' ? null : Number(v));

export function toSupply(item) {
  return {
    time: item.baseDatetime,
    suppAbility: num(item.suppAbility),
    currPwrTot: num(item.currPwrTot),
    forecastLoad: num(item.forecastLoad),
    suppReservePwr: num(item.suppReservePwr),
    suppReserveRate: num(item.suppReserveRate),
    operReservePwr: num(item.operReservePwr),
    operReserveRate: num(item.operReserveRate),
  };
}

/** sumperfuel5m: 8=태양광(시장), 9=풍력, 10=신재생. 시각 필드는 baseDateTime. */
export function toMix(item) {
  return {
    time: item.baseDateTime ?? item.baseDatetime,
    nuclear: num(item.fuelPwr4),
    coal: num(item.fuelPwr3) + num(item.fuelPwr7),
    gas: num(item.fuelPwr6),
    renewable: num(item.fuelPwr10),
    solar: num(item.fuelPwr8),
    wind: num(item.fuelPwr9),
    hydro: num(item.fuelPwr1),
    oil: num(item.fuelPwr2),
    pumped: num(item.fuelPwr5),
    total: num(item.fuelPwrTot),
    ppa: num(item.pEsmw),
    btm: num(item.bEmsw ?? item.pEmsw),
  };
}

/** PwrAmountByGen: 8=신재생(풍력 포함), 9=태양광. sumperfuel5m과 번호 의미가 다르다. */
export function toGen(item) {
  return {
    time: item.baseDatetime,
    nuclear: num(item.fuelPwr4),
    coal: num(item.fuelPwr3) + num(item.fuelPwr7),
    gas: num(item.fuelPwr6),
    renewable: num(item.fuelPwr8),
    solar: num(item.fuelPwr9),
    hydro: num(item.fuelPwr1),
    oil: num(item.fuelPwr2),
    pumped: num(item.fuelPwr5),
    total: num(item.fuelPwrTot),
  };
}
