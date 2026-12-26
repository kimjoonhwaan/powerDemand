import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResponse, toMix, toGen, toSupply } from '../server/kpx.js';
import { openDb } from '../server/db.js';
import { toDay, dateRange } from '../server/settlement.js';

const wrap = (items) =>
  `<response><header><resultCode>00</resultCode></header><body><items>${items}</items></body></response>`;

test('item이 1건이어도 배열로 읽고 숫자로 바꾼다', () => {
  const [item] = parseResponse(wrap('<item><baseDatetime>20261226102000</baseDatetime><currPwrTot>63254.1</currPwrTot></item>'));
  assert.equal(toSupply(item).time, '20261226102000');
  assert.equal(toSupply(item).currPwrTot, 63254.1);
});

test('게이트웨이 오류는 코드와 함께 던진다', () => {
  const xml = '<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>X</errMsg><returnReasonCode>32</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>';
  assert.throws(() => parseResponse(xml), /32/);
});

test('두 API의 fuelPwr 번호 의미를 구분한다', () => {
  const item = { baseDateTime: 't', baseDatetime: 't', fuelPwr3: '10', fuelPwr7: '1', fuelPwr8: '8', fuelPwr9: '9', fuelPwr10: '100' };
  assert.deepEqual([toMix(item).solar, toMix(item).wind, toMix(item).renewable], [8, 9, 100]);
  assert.deepEqual([toGen(item).solar, toGen(item).renewable], [9, 8]);
  assert.equal(toMix(item).coal, 11);
});

test('같은 시각은 덮어쓰고 최근 날짜만 돌려준다', () => {
  const db = openDb(':memory:');
  db.save('supply', [{ time: '20261225235500', v: 1 }, { time: '20261226000000', v: 2 }]);
  db.save('supply', [{ time: '20261226000000', v: 3 }]);
  assert.deepEqual(db.latestDay('supply'), [{ time: '20261226000000', v: 3 }]);
  db.close();
});

test('정산 데이터를 연료별 24시간으로 묶고 석탄은 합친다', () => {
  const day = toDay([
    { fuelTpCd: '유연탄', tradeNo: '01', amgo: '10' },
    { fuelTpCd: '무연탄', tradeNo: '01', amgo: '2' },
    { fuelTpCd: 'LNG', tradeNo: '24', amgo: '5' },
  ]);
  assert.equal(day.coal[0], 12);
  assert.equal(day.gas[23], 5);
});

test('조회 기간을 검사한다', () => {
  assert.deepEqual(dateRange('20260228', '20260301'), ['20260228', '20260301']);
  assert.throws(() => dateRange('20260230', '20260301'), RangeError);
  assert.throws(() => dateRange('20260302', '20260301'), RangeError);
  assert.throws(() => dateRange('20260101', '20261231'), RangeError);
});

test('최근 24시간만 돌려준다', () => {
  const db = openDb(':memory:');
  db.save('gen', ['20261225100000', '20261225100500', '20261226100000'].map((time) => ({ time })));
  assert.deepEqual(db.last24h('gen').map((r) => r.time), ['20261225100500', '20261226100000']);
  db.close();
});
