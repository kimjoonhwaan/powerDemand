import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourChanges, sameWindow } from '../client/src/stats.js';
import { daysBefore } from '../server/compare.js';
import { parseAsos, parseNcst } from '../server/weather.js';

const row = (hhmm, demand) => ({ time: `20261226${hhmm}00`, demand });

test('1시간 전 값이 있는 시점만 증감을 계산한다', () => {
  const changes = hourChanges([row('0000', 10), row('0030', 12), row('0100', 15)], 'demand');
  assert.deepEqual(changes.map((c) => [c.minute, c.change]), [[60, 5]]);
});

test('오늘 마지막 시각까지만 비교한다', () => {
  const s = sameWindow([row('0000', 10), row('0100', 20)], [row('0000', 30), row('0100', 25), row('0200', 99)]);
  assert.equal(s.same.demand, 25);
  assert.equal(s.basePeak.demand, 30);
});

test('52주 전은 같은 요일이다', () => {
  assert.equal(daysBefore('20261226', 364), '20251227');
  assert.equal(daysBefore('20260301', 1), '20260228');
});

test('기상청 응답을 같은 시각 형식으로 바꾼다', () => {
  assert.deepEqual(parseNcst([{ category: 'T1H', obsrValue: '3.2' }, { category: 'REH', obsrValue: '30' }], '20261226', '13'),
    [{ time: '20261226130000', temp: 3.2 }]);
  assert.deepEqual(parseAsos([{ tm: '2026-12-25 01:00', ta: '-1.5' }, { tm: '2026-12-25 02:00', ta: '' }]),
    [{ time: '20261225010000', temp: -1.5 }]);
});
